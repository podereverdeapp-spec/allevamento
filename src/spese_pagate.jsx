/* eslint-disable react-hooks/exhaustive-deps */
// ============================================================================
// v148 — SPESE PAGATE (ordine del Dott. Bizzarri; specifica del Sergente del 14/11/2026 ore 12:50;
// database e funzioni della versione 382 del programma di contabilità).
// v149 — nuova spesa rifatta (spese_nuova.jsx, procedura del Tenente del 20/11/2026 ore 11:59);
// «Le mie spese» con «Rimborsata» in blu e «Rifai la foto»; strumenti con residui ed elenco delle spese.
// Chi paga per l'azienda fotografa il documento: la spesa entra nel programma con il PDF,
// chi ha pagato e con che cosa. L'ufficio (Demaria, il Dottore o Colabucci) la controlla.
// - Solo gli abilitati (ci_spese_abilitati): il menu compare solo a loro (App.js).
// - L'app NON scrive mai nelle tabelle: archivio «cassa» + funzioni ci_* del database.
// - I messaggi del database si mostrano così come sono (sono già in italiano).
// ============================================================================
import { useState, useEffect, useRef } from "react";
import { supabase } from "./supabase";
import { t } from "./i18n";
import { oggiRoma } from "./dateRoma";
import { md5 } from "./md5";
import { caricaOpenCV, apriFoto, angoliTuttaFoto, trovaAngoli, raddrizza, raddrizzaDaSolo, biancoNero, jpegDa, creaPdf, centesimi, euro, leggiTesto, leggiPdf } from "./scanner";
import { leggiDocumento, leggiPagamento, altraCarta } from "./spese_lettura";   // v154 — lettura della ricevuta del bancomat
import { ARCHIVIO, CARTELLA, elencoCoda, togliDallaCoda, aggiornaInCoda, riprovaCoda, erroreDiRete } from "./spese_coda";
import NuovaSpesa from "./spese_nuova";   // v149 — passi 1–8 della nuova spesa
import RegistraStrumento from "./spese_registra";   // v150 — versione 392
import { mieSpeseAnticipi } from "./spese_anticipo";   // v153 — stato degli acconti (versione 403)
import IstruzioniSpese from "./spese_istruzioni";   // v154 — pulsante «📖 Istruzioni»
import { caricaStrumenti as caricaElenco, sogliaGialla, cartaSocieta, cifreDi, annullaStrumento, speseInCodaDi, registraPrelievo, salvaNelTelefono, dalTelefono, DA_CAMBIARE } from "./spese_strumenti";

const C = { primary: "#5C3D1E", border: "#D4C4A8", muted: "#8B7355", bg: "#F5F0E8", red: "#C0392B",
  green: "#2E7D32", orange: "#E67E22", yellow: "#B7950B", grey: "#7F8C8D", blue: "#1F6FB2", text: "#2D1B0E" };

const COLORE_STATO = { "Da controllare": C.grey, "Controllata": C.green, "Da chiarire": C.orange, "Annullata": C.grey, "Rimborsata": C.blue };
const SOLDI_PROPRI = ["Pagato da me", "La mia carta", "Carta di credito personale"];

const dataIt = (d) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "";
const oraIt = (ts) => ts ? new Date(ts).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const euroN = (n) => euro(Math.round(Number(n || 0) * 100));

// ---------------------------------------------------------------- piccoli pezzi grafici
const st = {
  scheda: { background: "#FFF", border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, margin: "10px 12px" },
  titolo: { fontSize: 16, fontWeight: 800, color: C.primary, margin: "0 0 8px" },
  etichetta: { display: "block", fontSize: 13, fontWeight: 700, color: C.text, margin: "10px 0 4px" },
  campo: { width: "100%", boxSizing: "border-box", padding: "12px 12px", fontSize: 17, border: `1.5px solid ${C.border}`, borderRadius: 10, background: "#FFF" },
  piccolo: { fontSize: 12, color: C.muted },
};
function Tasto({ children, onClick, colore = C.primary, pieno = true, disabled, grande, style }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ width: "100%", padding: grande ? "16px 12px" : "12px 12px", margin: "6px 0", fontSize: grande ? 17 : 15, fontWeight: 700,
        borderRadius: 12, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1,
        background: pieno ? colore : "#FFF", color: pieno ? "#FFF" : colore, border: `2px solid ${colore}`, ...style }}>
      {children}
    </button>
  );
}
function Avviso({ tipo = "info", children }) {
  const col = { ok: [C.green, "#E8F5E9"], ko: [C.red, "#FDECEA"], giallo: [C.yellow, "#FEF9E7"], info: [C.blue, "#EAF2FB"] }[tipo];
  return <div style={{ border: `1.5px solid ${col[0]}`, background: col[1], color: col[0], borderRadius: 10, padding: "10px 12px", fontSize: 14, fontWeight: 600, margin: "8px 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</div>;
}
function Bollino({ stato }) {
  return <span style={{ background: COLORE_STATO[stato] || C.grey, color: "#FFF", borderRadius: 8, padding: "2px 8px", fontSize: 12, fontWeight: 700,
    textDecoration: stato === "Annullata" ? "line-through" : "none" }}>{t(stato)}</span>;
}
// file scelto con un <input type=file> nascosto
function SceltaFile({ accept, capture, onFile, children, colore, pieno }) {
  const rif = useRef(null);
  return (
    <>
      <input ref={rif} type="file" accept={accept} capture={capture} style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onFile(f); }} />
      <Tasto colore={colore} pieno={pieno} grande onClick={() => rif.current && rif.current.click()}>{children}</Tasto>
    </>
  );
}

// ============================================================================
export default function SpesePagate({ abilitazione, utente, onCambio }) {
  const [vista, setVista] = useState("nuova");
  const [daChiarire, setDaChiarire] = useState(0);
  const [inAttesa, setInAttesa] = useState(0);
  const [giro, setGiro] = useState(0);           // cresce a ogni aggiornamento: «Le mie spese» si ricarica
  const [istruzioni, setIstruzioni] = useState(false);   // v154 — pagina «📖 Istruzioni» aperta
  const contanti = !!abilitazione?.puo_avere_contanti;

  const aggiornaContatori = async () => {
    const { count } = await supabase.from("ci_spese").select("id", { count: "exact", head: true }).eq("salvata_da", utente).eq("stato", "Da chiarire");
    setDaChiarire(count || 0);
    setInAttesa((await elencoCoda(utente)).length);
    setGiro((g) => g + 1);
    if (onCambio) onCambio();
  };
  useEffect(() => {
    aggiornaContatori();
    // spese rimaste nel telefono: si riprova all'apertura e quando torna la rete
    const riprova = async () => { await riprovaCoda(utente); aggiornaContatori(); };
    riprova();
    window.addEventListener("online", riprova);
    return () => window.removeEventListener("online", riprova);
  }, [utente]);

  const VISTE = [
    { id: "nuova", label: "Nuova spesa", icon: "➕" },
    { id: "mie", label: "Le mie spese", icon: "🧾", numero: daChiarire, attesa: inAttesa },
    ...(contanti ? [{ id: "contanti", label: "I miei contanti", icon: "💶" }] : []),
    { id: "strumenti", label: "Strumenti di pagamento", icon: "💳" },
  ];
  return (
    <div style={{ paddingBottom: 20 }}>
      {istruzioni && <IstruzioniSpese onChiudi={() => setIstruzioni(false)} />}
      <div style={{ padding: "12px 12px 0" }}>
        <button type="button" onClick={() => setIstruzioni(true)}
          style={{ width: "100%", padding: "11px 10px", borderRadius: 12, fontSize: 15, fontWeight: 800, cursor: "pointer", border: `2px solid ${C.orange}`, background: "#FFF7F0", color: C.primary }}>
          📖 {t("Istruzioni")}
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "12px 12px 0" }}>
        {VISTE.map((v) => (
          <button key={v.id} type="button" onClick={() => setVista(v.id)}
            style={{ position: "relative", padding: "10px 6px", borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: "pointer",
              border: `2px solid ${vista === v.id ? C.primary : C.border}`, background: vista === v.id ? C.primary : "#FFF", color: vista === v.id ? "#FFF" : C.text }}>
            {v.icon} {t(v.label)}
            {v.numero > 0 && <span style={{ position: "absolute", top: -7, right: -4, background: C.red, color: "#FFF", borderRadius: 10, padding: "1px 7px", fontSize: 11 }}>{v.numero}</span>}
            {!v.numero && v.attesa > 0 && <span style={{ position: "absolute", top: -7, right: -4, background: C.orange, color: "#FFF", borderRadius: 10, padding: "1px 7px", fontSize: 11 }}>📵 {v.attesa}</span>}
          </button>
        ))}
      </div>
      {/* la nuova spesa resta aperta anche se si guarda un'altra scheda: foto e dati non si perdono */}
      <div style={{ display: vista === "nuova" ? "block" : "none" }}><NuovaSpesa utente={utente} onFatto={aggiornaContatori} vaiAMie={() => setVista("mie")} /></div>
      {vista === "mie" && <LeMieSpese utente={utente} giro={giro} onCambio={aggiornaContatori} />}
      {vista === "contanti" && contanti && <IMieiContanti utente={utente} />}
      {vista === "strumenti" && <Strumenti utente={utente} />}
    </div>
  );
}

// ============================================================================
// LE MIE SPESE
// ============================================================================
function LeMieSpese({ utente, giro, onCambio }) {
  const [spese, setSpese] = useState(null);
  const [domande, setDomande] = useState({});
  const [coda, setCoda] = useState([]);
  const [aperta, setAperta] = useState(null);
  const [errore, setErrore] = useState("");
  const [messaggio, setMessaggio] = useState("");
  const [riprovo, setRiprovo] = useState(false);
  const [attivi, setAttivi] = useState(null);       // v150: nomi degli strumenti attivi della persona (null = non letti)

  const carica = async () => {
    setErrore("");
    const cd = await elencoCoda(utente);
    setCoda(cd);
    if (cd.some((v) => v.ultimoErrore)) { const r = await caricaElenco(utente); setAttivi(r.ora || r.errore ? null : r.elenco.map((x) => x.nome)); }
    // la lettura del database mostra anche le spese degli altri a chi gestisce i conti: qui solo le proprie
    const { data, error } = await supabase.from("ci_spese").select("*").eq("salvata_da", utente).order("salvata_il", { ascending: false }).limit(200);
    if (error) { setErrore(error.message); setSpese([]); return; }
    setSpese(data || []);
    const ids = (data || []).map((s) => s.id);
    if (ids.length) {
      const { data: d } = await supabase.from("ci_spese_domande").select("*").in("spesa_id", ids).order("scritta_il");
      const per = {}; (d || []).forEach((x) => { (per[x.spesa_id] = per[x.spesa_id] || []).push(x); });
      setDomande(per);
    } else setDomande({});
  };
  useEffect(() => { carica(); }, [utente, giro]);

  const riprova = async () => {
    setRiprovo(true); setMessaggio("");
    const r = await riprovaCoda(utente);
    const salvate = r.filter((x) => x.esito === "salvata").map((x) => x.numero);
    const rete = r.some((x) => x.esito === "rete");
    setMessaggio(rete ? t("Ancora niente rete: riprova più tardi.") : salvate.length ? t("Inviate: {n}", { n: salvate.join(", ") }) : t("Fatto."));
    setRiprovo(false); if (onCambio) onCambio(); else await carica();
  };

  return (
    <div>
      {coda.length > 0 && (
        <div style={st.scheda}>
          <div style={st.titolo}>📵 {t("Nel telefono, da inviare")}: {coda.length}</div>
          {coda.map((v) => (
            <div key={v.chiave} style={{ borderBottom: `1px solid ${C.border}`, padding: "8px 0" }}>
              <div style={{ fontWeight: 700 }}>{dataIt(v.data)} · {euroN(v.importo)} · {t(v.pagatoCon)} · {t(v.tipo)}{v.fornitore ? " · " + v.fornitore : ""}</div>
              {v.versione !== 149 && (
                <Avviso tipo="giallo">
                  {t("Preparata con la versione precedente dell'app: rifalla con la nuova (le foto restano nel telefono) oppure toglila.")}
                  <Tasto pieno={false} colore={C.red} onClick={async () => { await togliDallaCoda(v.chiave); if (onCambio) onCambio(); else carica(); }}>{t("Togli dal telefono")}</Tasto>
                </Avviso>
              )}
              {v.ultimoErrore && /^DOPPIONE:/.test(v.ultimoErrore) && <MotivoDoppione voce={v} utente={utente} onFatto={() => { if (onCambio) onCambio(); else carica(); }} />}
              {v.ultimoErrore && !/^DOPPIONE:/.test(v.ultimoErrore) && <Avviso tipo="ko">{t("Non salvata")}: {v.ultimoErrore}</Avviso>}
              {v.ultimoErrore && (DA_CAMBIARE.test(v.ultimoErrore) || (attivi && !attivi.includes(v.pagatoCon))) && <CambiaStrumento voce={v} utente={utente} onFatto={() => { if (onCambio) onCambio(); else carica(); }} />}
              {v.ultimoErrore && <Tasto pieno={false} colore={C.red} onClick={async () => { await togliDallaCoda(v.chiave); if (onCambio) onCambio(); else carica(); }}>{t("Togli dal telefono")}</Tasto>}
            </div>
          ))}
          <Tasto onClick={riprova} disabled={riprovo}>{riprovo ? t("Invio…") : t("Riprova ora")}</Tasto>
          {messaggio && <Avviso>{messaggio}</Avviso>}
        </div>
      )}
      {errore && <div style={st.scheda}><Avviso tipo="ko">{errore}</Avviso></div>}
      {spese === null && <div style={st.scheda}>{t("Caricamento...")}</div>}
      {spese && spese.length === 0 && !coda.length && <div style={st.scheda}>{t("Nessuna spesa salvata.")}</div>}
      {spese && spese.map((s) => (
        <div key={s.id} style={{ ...st.scheda, borderColor: s.stato === "Da chiarire" ? C.orange : C.border, borderWidth: s.stato === "Da chiarire" ? 2 : 1 }}>
          <div onClick={() => setAperta(aperta === s.id ? null : s.id)} style={{ cursor: "pointer" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ fontWeight: 800, fontSize: 16, textDecoration: s.stato === "Annullata" ? "line-through" : "none", color: s.stato === "Annullata" ? C.grey : C.text }}>{euroN(s.importo)}</span>
              <Bollino stato={s.stato} />
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              n. {s.numero} · {dataIt(s.data_documento)} · {t(s.pagato_con)} · {s.tipo_documento === "Altro" ? s.tipo_altro || t("Altro") : t(s.tipo_documento)}
              {s.fornitore_testo ? ` · ${s.fornitore_testo}` : ""}
            </div>
          </div>
          {aperta === s.id && <DettaglioSpesa spesa={s} domande={domande[s.id] || []} onCambio={() => { if (onCambio) onCambio(); else carica(); }} />}
        </div>
      ))}
    </div>
  );
}

// v150 — spesa rimasta nel telefono fermata perché lo strumento non è più attivo (registrazione annullata):
// la persona sceglie un altro strumento e la rimanda (lettera del Tenente del 20/11 ore 22:38). I file si ricaricano
// nella cartella del nuovo strumento, perché il percorso nasce dalla cartella.
function CambiaStrumento({ voce, utente, onFatto }) {
  const [elenco, setElenco] = useState(null);
  const [scelto, setScelto] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  useEffect(() => { (async () => { const r = await caricaElenco(utente); setElenco((r.elenco || []).filter((x) => x.nome !== "Contanti" && x.nome !== voce.pagatoCon)); })(); }, [utente, voce.pagatoCon]);
  const rimanda = async () => {
    const x = elenco.find((e) => e.nome === scelto);
    if (!x) return;
    setLavoro(true); setErrore("");
    await aggiornaInCoda({ ...voce, pagatoCon: x.nome, cartella: x.cartella, quotaDaMe: 0, ultimoErrore: null });
    const r = await riprovaCoda(utente, voce.chiave);
    const mio = r.find((y) => y.voce.chiave === voce.chiave);
    setLavoro(false);
    if (mio && mio.esito === "rete") setErrore(t("Ancora niente rete: riprova più tardi."));
    onFatto();
  };
  return (
    <div style={{ border: `1.5px solid ${C.orange}`, borderRadius: 10, padding: 10, margin: "6px 0" }}>
      <div style={{ fontSize: 14, fontWeight: 700 }}>{t("Scegli un altro strumento e rimanda la spesa")}</div>
      {elenco === null ? <div style={st.piccolo}>{t("Caricamento...")}</div> : (
        <select style={st.campo} value={scelto} onChange={(e) => setScelto(e.target.value)}>
          <option value="">—</option>
          {elenco.map((x) => <option key={x.nome} value={x.nome}>{t(x.nome)}</option>)}
        </select>
      )}
      <Tasto disabled={!scelto || lavoro} onClick={rimanda}>{lavoro ? t("Invio…") : t("Rimanda con questo strumento")}</Tasto>
      {errore && <Avviso tipo="ko">{errore}</Avviso>}
    </div>
  );
}

// spesa rimasta nel telefono che il database ha fermato come «DOPPIONE»: si invia di nuovo con il motivo
function MotivoDoppione({ voce, utente, onFatto }) {
  const [motivo, setMotivo] = useState("");
  const [lavoro, setLavoro] = useState(false);
  return (
    <Avviso tipo="giallo">
      {voce.ultimoErrore.replace(/^DOPPIONE:\s*/, "")}{"\n"}{t("Confermi che è una spesa diversa? Scrivi il motivo")}
      <input style={{ ...st.campo, marginTop: 6 }} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Tasto disabled={!motivo.trim() || lavoro} onClick={async () => {
        setLavoro(true);
        await aggiornaInCoda({ ...voce, confermaDoppione: motivo.trim(), ultimoErrore: null });
        await riprovaCoda(utente, voce.chiave);
        setLavoro(false); onFatto();
      }}>{t("Salva con il motivo")}</Tasto>
    </Avviso>
  );
}

async function apriDallArchivio(percorso) {
  const { data, error } = await supabase.storage.from(ARCHIVIO).createSignedUrl(percorso, 300);
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener");
}

// v153 — acconto o caparra: stato letto con ci_mie_spese_anticipi() (lettera del Tenente del 25/11 ore 12:46, punto 4)
const NOMI_ANTICIPO = { acconto: "Acconto", caparra: "Caparra confirmatoria", caparra_penitenziale: "Caparra penitenziale" };
const NOMI_STATO_ANTICIPO = { aperto: "Aperto: aspetta la fattura", chiuso: "Chiuso", annullato: "Annullato" };
function StatoAcconto({ spesa }) {
  const [riga, setRiga] = useState(undefined);
  useEffect(() => { let vivo = true; mieSpeseAnticipi().then((r) => { if (vivo) setRiga(r === null ? null : r.find((x) => x.spesa_id === spesa.id) || null); }); return () => { vivo = false; }; }, [spesa.id]);
  return (
    <div style={{ background: "#FEF5E7", borderRadius: 10, padding: "8px 10px", margin: "6px 0", fontSize: 14 }}>
      <b>💰 {t(NOMI_ANTICIPO[spesa.anticipo_tipo] || spesa.anticipo_tipo)}</b>
      {riga === undefined ? <div style={st.piccolo}>{t("Caricamento...")}</div> : riga === null ? <div style={st.piccolo}>{t("Stato non disponibile")}</div> : <>
        <div>{t("Stato")}: <b>{t(NOMI_STATO_ANTICIPO[riga.stato] || riga.stato)}</b>{riga.esito ? ` · ${riga.esito}` : ""}</div>
        {riga.fornitore && <div>{t("Fornitore")}: {riga.fornitore}</div>}
        {riga.documento && <div>{t("Documento")}: {riga.documento}</div>}
        {riga.consegna_prevista && <div>{t("Consegna prevista")}: {dataIt(riga.consegna_prevista)}</div>}
        {riga.residuo != null && <div>{t("Ancora da agganciare a una fattura")}: <b>{euroN(riga.residuo)}</b></div>}
      </>}
      <div style={st.piccolo}>{t("Un acconto sbagliato non si corregge: si annulla e si registra di nuovo.")}</div>
    </div>
  );
}
function DettaglioSpesa({ spesa, domande, onCambio }) {
  const [risposta, setRisposta] = useState("");
  const [motivo, setMotivo] = useState("");
  const [annullo, setAnnullo] = useState(false);
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const apri = async (p) => { setErrore(""); try { await apriDallArchivio(p); } catch (e) { setErrore(e.message || String(e)); } };
  const chiama = async (funzione, parametri) => {
    setLavoro(true); setErrore("");
    const { error } = await supabase.rpc(funzione, parametri);
    setLavoro(false);
    if (error) { setErrore(erroreDiRete(error) ? t("Niente rete: riprova più tardi.") : error.message); return false; }
    onCambio(); return true;
  };
  return (
    <div style={{ marginTop: 10, borderTop: `1px solid ${C.border}`, paddingTop: 8 }}>
      <div style={st.piccolo}>{t("Salvata il {d}", { d: oraIt(spesa.salvata_il) })}{spesa.data_pagamento && spesa.data_pagamento !== spesa.data_documento ? ` · ${t("Data del pagamento")}: ${dataIt(spesa.data_pagamento)}` : ""}</div>
      {spesa.totale_letto != null && Number(spesa.totale_letto) !== Number(spesa.importo_scritto) && <div style={st.piccolo}>{t("Totale letto sul documento")}: {euroN(spesa.totale_letto)}</div>}
      {spesa.nota && <div style={{ fontSize: 14, margin: "6px 0" }}>📝 {spesa.nota}</div>}
      {spesa.annullata_motivo && <div style={{ fontSize: 14, margin: "6px 0", color: C.grey }}>{t("Motivo dell'annullamento")}: {spesa.annullata_motivo}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        {spesa.pdf_percorso && <Tasto pieno={false} colore={C.blue} onClick={() => apri(spesa.pdf_percorso)}>📄 {t("Apri il PDF")}</Tasto>}
        {spesa.pagamento_percorso && <Tasto pieno={false} colore={C.blue} onClick={() => apri(spesa.pagamento_percorso)}>💳 {t("Ricevuta del pagamento")}</Tasto>}
        {spesa.foto_percorso && <Tasto pieno={false} colore={C.blue} onClick={() => apri(spesa.foto_percorso)}>📸 {t("Foto dell'oggetto")}</Tasto>}
      </div>
      {spesa.anticipo_tipo && <StatoAcconto spesa={spesa} />}
      {(spesa.stato === "Da controllare" || spesa.stato === "Da chiarire") && !spesa.anticipo_tipo && <RifaiFoto spesa={spesa} onCambio={onCambio} />}   {/* v152 — anche «Da chiarire» (decisione del Dott. Bizzarri 24/11 15:41) */}
      {domande.length > 0 && (
        <div style={{ margin: "8px 0" }}>
          {domande.map((d) => (
            <div key={d.id} style={{ background: d.tipo === "Domanda" ? "#FEF5E7" : "#EAF2FB", borderRadius: 10, padding: "8px 10px", margin: "6px 0", fontSize: 14 }}>
              <div style={{ fontSize: 11, color: C.muted }}>{t(d.tipo)} · {oraIt(d.scritta_il)}</div>
              {d.testo}
            </div>
          ))}
        </div>
      )}
      {spesa.stato === "Da chiarire" && (
        <div>
          <label style={st.etichetta}>{t("La tua risposta all'ufficio")}</label>
          <textarea style={{ ...st.campo, minHeight: 70 }} value={risposta} onChange={(e) => setRisposta(e.target.value)} />
          <Tasto colore={C.orange} disabled={!risposta.trim() || lavoro} onClick={async () => { if (await chiama("ci_spesa_rispondi", { p_spesa: spesa.id, p_testo: risposta.trim() })) setRisposta(""); }}>{t("Invia la risposta")}</Tasto>
        </div>
      )}
      {spesa.stato === "Da controllare" && spesa.pagato_con === "Contanti" && (
        <div style={st.piccolo}>{t("Spesa in contanti: è già nella cassa. Se va annullata, chiedi all'ufficio.")}</div>
      )}
      {spesa.stato === "Da controllare" && spesa.pagato_con !== "Contanti" && !annullo && <Tasto pieno={false} colore={C.red} onClick={() => setAnnullo(true)}>{t("Annulla questa spesa")}</Tasto>}
      {spesa.stato === "Da controllare" && spesa.pagato_con !== "Contanti" && annullo && (
        <div>
          <label style={st.etichetta}>{t("Motivo dell'annullamento")}</label>
          <input style={st.campo} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Tasto colore={C.red} disabled={!motivo.trim() || lavoro} onClick={() => chiama("ci_spesa_annulla", { p_spesa: spesa.id, p_motivo: motivo.trim() })}>{t("Conferma l'annullamento")}</Tasto>
          <Tasto pieno={false} onClick={() => setAnnullo(false)}>{t("Non annullare")}</Tasto>
        </div>
      )}
      {errore && <Avviso tipo="ko">{errore}</Avviso>}
    </div>
  );
}

// «Rifai la foto»: si sostituisce un file della spesa finché l'ufficio non l'ha controllata
// (decisioni del 17/11 21:13 e dell'11/11 21:49; funzione ci_spesa_sostituisci_file del Tenente).
function RifaiFoto({ spesa, onCambio }) {
  const [aperto, setAperto] = useState(false);
  const [quale, setQuale] = useState("");
  const [lavoro, setLavoro] = useState("");
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState("");
  // CARTELLA/anno/mese: dal PDF; per «Altro» senza documento dagli altri file della spesa
  const unFile = spesa.pdf_percorso || spesa.pagamento_percorso || spesa.foto_percorso || "";
  const dd = String(spesa.data_documento || "");
  const cartella = unFile ? String(unFile).split("/").slice(0, 3).join("/") : `${CARTELLA[spesa.pagato_con] || (cifreDi(spesa.pagato_con) ? `CARTA ${cifreDi(spesa.pagato_con)}` : "PAGATE DALLE PERSONE")}/${dd.slice(0, 4)}/${dd.slice(5, 7)}`;
  const voci = [["documento", "Il documento"], ...(spesa.pagamento_percorso || !["Contanti", "Pagato da me"].includes(spesa.pagato_con) ? [["pagamento", "La ricevuta del pagamento"]] : []), ...(spesa.foto_percorso || spesa.bene ? [["bene", "La foto del bene"]] : [])];
  const nuovoFile = async (file) => {
    setErrore(""); setFatto(""); setLavoro(t("Preparo il file…"));
    try {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
      let byte, tipo, testi = null;
      if (quale === "documento") {
        if (pdf) { byte = new Uint8Array(await file.arrayBuffer()); const { pagine } = await leggiPdf(byte); testi = pagine.map((p) => p.testo); }
        else {
          const foto = await apriFoto(file);
          let ang = null;
          try { const x = await caricaOpenCV(); const r = trovaAngoli(x.cv, foto); ang = r && r.angoli; } catch (e) { ang = null; }
          const bn = biancoNero(raddrizza(foto, ang || angoliTuttaFoto(foto)));
          byte = creaPdf([{ jpeg: await jpegDa(bn, 0.7), w: bn.width, h: bn.height }]);
          testi = [await leggiTesto(bn)];
        }
        tipo = "pdf";
      } else if (pdf && quale === "pagamento") { byte = new Uint8Array(await file.arrayBuffer()); tipo = "pdf"; }
      else { const c = await apriFoto(file, quale === "bene" ? 1280 : 1600); byte = await jpegDa(c, 0.8); tipo = "jpg"; }
      const impronta = md5(byte);
      // nomi dei file (lettera del Tenente del 20/11 ore 12:28, punto 4): il vecchio file resta come traccia
      const improntaDoc = (String(unFile).split("/").pop().match(/^[0-9a-f]{32}/) || [""])[0];
      // v150: la cartella è quella che dà ci_spese_cartella (una spesa spostata dall'ufficio su un'altra carta
      // mette le foto rifatte nella cartella della carta nuova: lettera del Tenente del 21/11 ore 02:55, punto 2)
      let dove = cartella;
      const cc = await supabase.rpc("ci_spese_cartella", { p_pagato_con: spesa.pagato_con });
      if (cc.error && erroreDiRete(cc.error)) throw cc.error;
      if (!cc.error && typeof cc.data === "string" && cc.data && dd.length >= 7) dove = `${cc.data}/${dd.slice(0, 4)}/${dd.slice(5, 7)}`;
      const percorso = quale === "documento" ? `${dove}/${impronta}.pdf`
        : improntaDoc ? `${dove}/${improntaDoc}-${quale === "pagamento" ? "pagamento" : "oggetto"}-${impronta}.${tipo}`
        : `${dove}/${impronta}-${quale === "pagamento" ? "pagamento" : "oggetto"}-${impronta}.${tipo}`;   // senza file: la stessa impronta due volte
      setLavoro(t("Salvo…"));
      const up = await supabase.storage.from(ARCHIVIO).upload(percorso, new Blob([byte], { type: tipo === "pdf" ? "application/pdf" : "image/jpeg" }), { contentType: tipo === "pdf" ? "application/pdf" : "image/jpeg", upsert: false });
      if (up.error && !/already exists|duplicate/i.test(up.error.message || "") && String(up.error.statusCode) !== "409") throw up.error;
      const { error } = await supabase.rpc("ci_spesa_sostituisci_file", { p_spesa: spesa.id, p_quale: quale, p_percorso: percorso, p_impronta: impronta });
      if (error) throw error;
      let msg = t("File sostituito");
      if (testi) {
        const l = leggiDocumento(spesa.tipo_documento, testi);
        if (l.cent != null && Math.round(Number(spesa.importo) * 100) !== l.cent) msg += "\n" + t("Il documento dice {a}, la spesa ha {b}: avvisa l'ufficio", { a: euro(l.cent), b: euroN(spesa.importo) });
      }
      setFatto(msg); setQuale(""); onCambio();
    } catch (e) { setErrore(erroreDiRete(e) ? t("Niente rete: riprova più tardi.") : (e.message || String(e))); }
    setLavoro("");
  };
  if (!aperto) return <Tasto pieno={false} onClick={() => setAperto(true)}>📷 {t("Rifai la foto")}</Tasto>;
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 10, margin: "6px 0" }}>
      {!quale && voci.map(([v, e]) => <Tasto key={v} pieno={false} onClick={() => setQuale(v)}>{t(e)}</Tasto>)}
      {quale && (
        <>
          <SceltaFile accept="image/*" capture="environment" onFile={nuovoFile}>📷 {t("Scatta la foto")}</SceltaFile>
          <SceltaFile accept={quale === "bene" ? "image/*" : "image/*,application/pdf,.pdf"} onFile={nuovoFile} pieno={false}>📁 {t("Carica dal telefono")}</SceltaFile>
          <Tasto pieno={false} onClick={() => setQuale("")}>← {t("Indietro")}</Tasto>
        </>
      )}
      {lavoro && <Avviso>{lavoro}</Avviso>}
      {errore && <Avviso tipo="ko">{errore}</Avviso>}
      {fatto && <Avviso tipo="ok">✓ {fatto}</Avviso>}
      <Tasto pieno={false} colore={C.grey} onClick={() => { setAperto(false); setQuale(""); }}>{t("Chiudi")}</Tasto>
    </div>
  );
}

// ============================================================================
// I MIEI CONTANTI
// ============================================================================
function IMieiContanti({ utente }) {
  const [saldo, setSaldo] = useState(null);
  const [movimenti, setMovimenti] = useState([]);
  const [persone, setPersone] = useState([]);
  const [modulo, setModulo] = useState("");          // "prelievo" | "consegna"
  const [carte, setCarte] = useState([]);            // v150: carte della società della persona
  const [carta, setCarta] = useState("");
  const [importo, setImporto] = useState("");
  const [data, setData] = useState(oggiRoma());
  const [nota, setNota] = useState("");
  const [aChi, setAChi] = useState("");
  const [ricevuta, setRicevuta] = useState(null);    // v154: { byte, tipo: "jpg"|"pdf", letto }
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState("");
  const [annullaId, setAnnullaId] = useState(null);
  const [motivo, setMotivo] = useState("");

  const carica = async () => {
    const [s, m, p] = await Promise.all([
      supabase.rpc("ci_contanti_saldi"),
      supabase.from("ci_contanti").select("*").or(`persona.eq.${utente},a_persona.eq.${utente}`).order("creato_il", { ascending: false }).limit(60),
      supabase.rpc("ci_spese_persone_contanti"),
    ]);
    if (s.error) setErrore(s.error.message);
    setSaldo(((s.data || []).find((r) => r.persona === utente)) || { prelievi: 0, ricevuti: 0, spese: 0, consegnati: 0, saldo: 0 });
    setMovimenti(m.data || []);
    setPersone(p.data || []);
  };
  useEffect(() => { carica(); }, [utente]);
  useEffect(() => { (async () => {
    const r = await caricaElenco(utente);
    const c = (r.elenco || []).filter(cartaSocieta);
    setCarte(c); if (c.length === 1) setCarta(c[0].nome);
  })(); }, [utente]);

  const nomeDi = (id) => (persone.find((p) => p.profilo_id === id) || {}).nome || t("altra persona");
  const chiudi = () => { setModulo(""); setImporto(""); setData(oggiRoma()); setNota(""); setAChi(""); setRicevuta(null); setErrore(""); };
  const cent = centesimi(importo);

  const registra = async () => {
    if (cent == null || cent <= 0) { setErrore(t("Scrivi l'importo")); return; }
    if (!data || data > oggiRoma()) { setErrore(t("La data non può essere nel futuro")); return; }
    setLavoro(true); setErrore(""); setFatto("");
    try {
      if (modulo === "prelievo") {
        if (!carta) { setLavoro(false); setErrore(t("Scegli la carta del prelievo")); return; }
        if (!ricevuta) { setLavoro(false); setErrore(t("Manca la foto della ricevuta del bancomat")); return; }
        let foto = null;
        {
          const impronta = md5(ricevuta.byte);
          const tipoFile = ricevuta.tipo === "pdf" ? "application/pdf" : "image/jpeg";
          foto = `PRELIEVI/${data.slice(0, 4)}/${data.slice(5, 7)}/${impronta}.${ricevuta.tipo}`;
          const { error } = await supabase.storage.from(ARCHIVIO).upload(foto, new Blob([ricevuta.byte], { type: tipoFile }), { contentType: tipoFile, upsert: false });
          if (error && !/already exists|duplicate/i.test(error.message || "") && String(error.statusCode) !== "409") throw error;
        }
        const { data: r, error } = await registraPrelievo({ data, importo: cent / 100, foto, nota: nota.trim() || null, strumento: carta });
        if (error) throw error;
        setFatto(t("Prelievo registrato") + (r && r.strumento ? ` – ${t(r.strumento)}` : "") + (r && r.codice_attesa ? ` (${r.codice_attesa})` : ""));
      } else {
        if (!aChi) { setLavoro(false); setErrore(t("Scegli chi riceve i contanti")); return; }
        const { error } = await supabase.rpc("ci_contanti_consegna", { p_a_persona: aChi, p_data: data, p_importo: cent / 100, p_nota: nota.trim() || null });
        if (error) throw error;
        setFatto(t("Consegna registrata: aspetta la conferma di {n}", { n: nomeDi(aChi) }));
      }
      chiudi(); await carica();
    } catch (e) {
      setErrore(erroreDiRete(e) ? t("Niente rete: riprova più tardi.") : (e.message || String(e)));
    }
    setLavoro(false);
  };
  const azione = async (funzione, parametri, okTesto) => {
    setLavoro(true); setErrore(""); setFatto("");
    const { error } = await supabase.rpc(funzione, parametri);
    setLavoro(false);
    if (error) { setErrore(erroreDiRete(error) ? t("Niente rete: riprova più tardi.") : error.message); return; }
    setFatto(okTesto); setAnnullaId(null); setMotivo(""); carica();
  };

  // v154 — ricevuta del bancomat letta come quella del POS (ordine del Dott. Bizzarri 30/11 16:57)
  const nuovaRicevuta = async (file) => {
    setErrore(""); setLavoro(true);
    try {
      let byte, tipo, testo = "", sparso = "";
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
        if (file.size > 20 * 1024 * 1024) throw new Error(t("Il PDF supera 20 MB"));
        byte = new Uint8Array(await file.arrayBuffer()); tipo = "pdf";
        const { pagine: pp } = await leggiPdf(byte);
        testo = pp.map((x) => x.testo).join("\n");
        if (testo.replace(/\s/g, "").length < 10) testo = (await Promise.all(pp.map((x) => leggiTesto(x.tela)))).join("\n");
      } else {
        const c = await raddrizzaDaSolo(await apriFoto(file, 1600));
        byte = await jpegDa(c, 0.8); tipo = "jpg";
        testo = await leggiTesto(c); sparso = await leggiTesto(c, "sparso");
      }
      const letto = leggiPagamento(testo, sparso);
      setRicevuta({ byte, tipo, letto });
      if (centesimi(importo) == null && letto.cent != null) setImporto((letto.cent / 100).toFixed(2).replace(".", ","));
      if (letto.data && letto.data <= oggiRoma()) setData(letto.data);
    } catch (e) { setErrore(t("La ricevuta non si apre") + ": " + (e.message || e)); }
    setLavoro(false);
  };
  const avvisiRicevuta = () => {
    const a = [];
    if (!ricevuta) return a;
    const l = ricevuta.letto || {};
    const attese = cifreDi(carte.find((x) => x.nome === carta) || carta);
    if (l.cent != null && cent != null && l.cent !== cent) a.push(["ko", t("La ricevuta dice {a}, tu hai scritto {b}: controlla", { a: euro(l.cent), b: euro(cent) })]);
    if (attese && altraCarta(l.cifre, attese)) a.push(["ko", t("Questa ricevuta è della carta ****{c}: hai scelto lo strumento giusto?", { c: l.cifre })]);
    if (l.data && data && l.data !== data) a.push(["giallo", t("La ricevuta è del {a}, tu hai scritto {b}: controlla", { a: dataIt(l.data), b: dataIt(data) })]);
    if (l.cent == null) a.push(["giallo", t("Importo non letto sulla ricevuta: controlla a vista.")]);
    return a;
  };

  const daConfermare = movimenti.filter((m) => m.tipo === "Consegna" && m.a_persona === utente && !m.confermata_il && !m.annullata_il);
  return (
    <div>
      <div style={st.scheda}>
        <div style={st.titolo}>💶 {t("I miei contanti")}</div>
        {saldo === null ? t("Caricamento...") : (
          <>
            <div style={{ fontSize: 15 }}>{t("Devi avere in mano")}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: Number(saldo.saldo) < 0 ? C.red : C.primary }}>{euroN(saldo.saldo)}</div>
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, marginTop: 4 }}>
              + {t("Prelievi")}: {euroN(saldo.prelievi)}<br />
              + {t("Ricevuti")}: {euroN(saldo.ricevuti)}<br />
              − {t("Spese")}: {euroN(saldo.spese)}<br />
              − {t("Consegnati")}: {euroN(saldo.consegnati)}
            </div>
          </>
        )}
      </div>

      {daConfermare.length > 0 && (
        <div style={{ ...st.scheda, borderColor: C.orange, borderWidth: 2 }}>
          <div style={st.titolo}>{t("Contanti da confermare")}</div>
          {daConfermare.map((m) => (
            <div key={m.id} style={{ padding: "6px 0", borderBottom: `1px solid ${C.border}` }}>
              <div style={{ fontWeight: 700 }}>{euroN(m.importo)} {t("da")} {nomeDi(m.persona)} · {dataIt(m.data)}</div>
              {m.nota && <div style={st.piccolo}>{m.nota}</div>}
              <Tasto colore={C.green} disabled={lavoro} onClick={() => azione("ci_contanti_conferma", { p_id: m.id }, t("Ricevuta confermata"))}>✓ {t("Confermo di averli ricevuti")}</Tasto>
            </div>
          ))}
        </div>
      )}

      <div style={st.scheda}>
        {!modulo && (
          <>
            <Tasto grande disabled={!carte.length} onClick={() => { chiudi(); setModulo("prelievo"); }}>🏧 {t("Prelievo con una carta della società")}</Tasto>
            <Tasto grande pieno={false} onClick={() => { chiudi(); setModulo("consegna"); }}>🤝 {t("Consegna a un'altra persona")}</Tasto>
            <div style={st.piccolo}>{t("Anche la restituzione in ufficio è una consegna: si consegna a chi tiene la cassa.")}</div>
          </>
        )}
        {modulo && (
          <>
            <div style={st.titolo}>{modulo === "prelievo" ? "🏧 " + t("Prelievo con una carta della società") : "🤝 " + t("Consegna a un'altra persona")}</div>
            {modulo === "prelievo" && (
              <>
                <label style={st.etichetta}>{t("Carta del prelievo")}</label>
                <select style={st.campo} value={carta} onChange={(e) => setCarta(e.target.value)}>
                  <option value="">—</option>
                  {carte.map((x) => <option key={x.nome} value={x.nome}>{t(x.nome)}{x.esercente ? ` · ${x.esercente}` : ""}</option>)}
                </select>
              </>
            )}
            {modulo === "consegna" && (
              <>
                <label style={st.etichetta}>{t("A chi")}</label>
                <select style={st.campo} value={aChi} onChange={(e) => setAChi(e.target.value)}>
                  <option value="">—</option>
                  {persone.filter((p) => p.profilo_id !== utente).map((p) => <option key={p.profilo_id} value={p.profilo_id}>{p.nome}</option>)}
                </select>
              </>
            )}
            <label style={st.etichetta}>{t("Importo (€)")}</label>
            <input style={{ ...st.campo, fontSize: 22, fontWeight: 800 }} inputMode="decimal" value={importo} onChange={(e) => setImporto(e.target.value)} placeholder="0,00" />
            <label style={st.etichetta}>{t("Data")}</label>
            <input style={st.campo} type="date" value={data} max={oggiRoma()} onChange={(e) => setData(e.target.value)} />
            {modulo === "prelievo" && (ricevuta
              ? <Tasto pieno={false} colore={C.red} onClick={() => setRicevuta(null)}>{t("Togli la foto della ricevuta")}</Tasto>
              : <>
                  <div style={st.etichetta}>{t("Ricevuta del bancomat (obbligatoria)")}</div>
                  <SceltaFile accept="image/*" capture="environment" pieno={false} onFile={nuovaRicevuta}>📸 {t("Scatta la foto")}</SceltaFile>
                  <SceltaFile accept="image/*,application/pdf,.pdf" pieno={false} onFile={nuovaRicevuta}>📁 {t("Carica dal telefono")}</SceltaFile>
                </>)}
            {modulo === "prelievo" && lavoro && !ricevuta && <div style={st.piccolo}>{t("Leggo la ricevuta…")}</div>}
            {modulo === "prelievo" && ricevuta && (() => { const l = ricevuta.letto || {}; return (
              <div style={{ ...st.piccolo, color: C.green }}>✓ {t("Ricevuta pronta")} · {t("Letto")}: {l.cent != null ? euro(l.cent) : "—"}{l.cifre ? ` · ****${l.cifre}` : ""}{l.data ? ` · ${dataIt(l.data)}` : ""}</div>); })()}
            {modulo === "prelievo" && avvisiRicevuta().map(([tipo, testo], i) => <Avviso key={i} tipo={tipo}>⚠ {testo}</Avviso>)}
            <label style={st.etichetta}>{t("Nota (facoltativa)")}</label>
            <input style={st.campo} value={nota} onChange={(e) => setNota(e.target.value)} />
            <Tasto grande colore={C.green} disabled={lavoro || (modulo === "prelievo" && (!ricevuta || !carta))} onClick={registra}>{lavoro ? t("Salvo…") : t("Registra")}</Tasto>
            <Tasto pieno={false} onClick={chiudi}>{t("Annulla")}</Tasto>
          </>
        )}
        {errore && <Avviso tipo="ko">{errore}</Avviso>}
        {fatto && <Avviso tipo="ok">✓ {fatto}</Avviso>}
      </div>

      <div style={st.scheda}>
        <div style={st.titolo}>{t("Movimenti")}</div>
        {movimenti.length === 0 && <div style={st.piccolo}>{t("Nessun movimento.")}</div>}
        {movimenti.map((m) => {
          const mio = m.persona === utente;
          const annullabile = mio && !m.annullata_il && (m.tipo === "Prelievo" || (m.tipo === "Consegna" && !m.confermata_il));
          const testo = m.tipo === "Prelievo" ? t("Prelievo")
            : mio ? t("Consegnati a {n}", { n: nomeDi(m.a_persona) }) : t("Ricevuti da {n}", { n: nomeDi(m.persona) });
          return (
            <div key={m.id} style={{ padding: "8px 0", borderBottom: `1px solid ${C.border}`, color: m.annullata_il ? C.grey : C.text }}>
              <div style={{ display: "flex", justifyContent: "space-between", textDecoration: m.annullata_il ? "line-through" : "none" }}>
                <span>{dataIt(m.data)} · {testo}</span><b>{euroN(m.importo)}</b>
              </div>
              <div style={st.piccolo}>
                {m.annullata_il ? `${t("Annullato")}: ${m.annullata_motivo || ""}` : m.tipo === "Consegna" ? (m.confermata_il ? `✓ ${t("Confermata")} ${oraIt(m.confermata_il)}` : t("In attesa di conferma")) : ""}
                {m.nota ? ` · ${m.nota}` : ""}
              </div>
              {annullabile && annullaId !== m.id && <button type="button" onClick={() => { setAnnullaId(m.id); setMotivo(""); }} style={{ background: "none", border: "none", color: C.red, fontWeight: 700, padding: "4px 0", cursor: "pointer" }}>{t("Registrato per errore? Annulla")}</button>}
              {annullaId === m.id && (
                <div>
                  <input style={st.campo} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={t("Motivo dell'annullamento")} />
                  <Tasto colore={C.red} disabled={!motivo.trim() || lavoro} onClick={() => azione("ci_contanti_annulla", { p_id: m.id, p_motivo: motivo.trim() }, t("Annullato"))}>{t("Conferma l'annullamento")}</Tasto>
                  <Tasto pieno={false} onClick={() => setAnnullaId(null)}>{t("Non annullare")}</Tasto>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// STRUMENTI DI PAGAMENTO
// ============================================================================
function Strumenti({ utente }) {
  const [elenco, setElenco] = useState(null);       // [{ nome, cartella, tipo, esercente, ultime_cifre, registrato_da_me, limite, resta, nota, soglia_gialla }]
  const [errore, setErrore] = useState("");
  const [aperto, setAperto] = useState(null);
  const [spese, setSpese] = useState(null);
  const [erroreSpese, setErroreSpese] = useState("");
  const [registra, setRegistra] = useState(false);    // v150
  const [annullo, setAnnullo] = useState(null);       // v150: { nome, inCoda }
  const [lavoro, setLavoro] = useState(false);
  const [fatto, setFatto] = useState("");
  const carica = async () => {
    const r = await caricaElenco(utente);
    setElenco(r.elenco);
    setErrore(r.errore ? (r.errore === "rete" ? t("Niente rete: riprova più tardi.") : r.errore) : "");
  };
  useEffect(() => { carica(); }, [utente]);
  const chiediAnnullo = async (x) => { setFatto(""); setErrore(""); setAnnullo({ nome: x.nome, cifre: cifreDi(x), inCoda: await speseInCodaDi(utente, x.nome) }); };
  const annulla = async () => {
    setLavoro(true);
    const r = await annullaStrumento(annullo.nome, annullo.motivo);
    setLavoro(false);
    if (r.esito === "ok") {
      // l'elenco salvato nel telefono si aggiorna subito, anche se poi manca la rete
      const salvati = dalTelefono(utente);
      if (salvati) salvaNelTelefono(utente, (salvati.elenco || []).filter((e) => e.nome !== annullo.nome));
      setFatto(t("Registrazione annullata: {n}", { n: t(annullo.nome) })); setAnnullo(null); await carica(); return;
    }
    setErrore(r.esito === "rete" ? t("Niente rete: riprova più tardi.") : r.messaggio);
  };
  const apriSpese = async (nome) => {
    if (aperto === nome) { setAperto(null); return; }
    setAperto(nome); setSpese(null); setErroreSpese("");
    const { data, error } = await supabase.rpc("ci_spese_dello_strumento", { p_strumento: nome });
    if (error) { setErroreSpese(erroreDiRete(error) ? t("Niente rete: riprova più tardi.") : error.message); setSpese([]); return; }
    setSpese(Array.isArray(data) ? data : []);
  };
  return (
    <div>
      {errore && <div style={st.scheda}><Avviso tipo="ko">{errore}</Avviso></div>}
      {fatto && <div style={st.scheda}><Avviso tipo="ok">✓ {fatto}</Avviso></div>}
      {!registra && <div style={{ margin: "10px 12px" }}><Tasto pieno={false} onClick={() => { setFatto(""); setRegistra(true); }}>➕ {t("Registra uno strumento della società")}</Tasto></div>}
      {registra && <RegistraStrumento onChiudi={() => setRegistra(false)} onFatto={async () => { setRegistra(false); await carica(); }} />}
      {elenco === null && <div style={st.scheda}>{t("Caricamento...")}</div>}
      {elenco && elenco.map((x) => {
        const soglia = sogliaGialla(x);
        const giallo = soglia != null && x.resta != null && Number(x.resta) < soglia;
        const rosso = x.resta != null && Number(x.resta) < 0;
        const condivisa = !SOLDI_PROPRI.includes(x.nome) && x.nome !== "Contanti";
        return (
          <div key={x.nome} style={st.scheda}>
            <div style={st.titolo}>💳 {t(x.nome)}</div>
            {x.esercente && <div style={{ fontSize: 13, color: C.muted, marginTop: -6, marginBottom: 6 }}>{x.esercente}</div>}
            {cartaSocieta(x) && x.limite == null && x.resta == null ? <div style={{ fontSize: 14, color: C.muted }}>{t("Limite: da inserire dall'amministrazione")}</div>
            : x.limite != null || x.resta != null ? (
              <div style={{ fontSize: 14, lineHeight: 1.8 }}>
                {x.nome !== "Contanti" && x.limite != null && <>{t("Limite")}: <b>{euroN(x.limite)}</b><br /></>}
                {x.nome === "Contanti" ? t("In carico") : t("Resta")}: <b style={{ color: rosso ? C.red : giallo ? C.yellow : C.green, fontSize: 20 }}>{euroN(x.resta)}</b>
              </div>
            ) : <div style={{ fontSize: 14, color: C.muted }}>{t(x.nota || "Saldo non disponibile")}</div>}
            {condivisa && <Tasto pieno={false} onClick={() => apriSpese(x.nome)}>{aperto === x.nome ? t("Chiudi") : t("Spese di questo strumento")}</Tasto>}
            {x.registrato_da_me && (!annullo || annullo.nome !== x.nome) && <Tasto pieno={false} colore={C.red} onClick={() => chiediAnnullo(x)}>{t("Annulla la registrazione")}</Tasto>}
            {annullo && annullo.nome === x.nome && (
              annullo.inCoda > 0 ? (
                <Avviso tipo="ko">
                  {t("Hai {n} spese con questa carta ancora da inviare: inviale prima di annullare", { n: annullo.inCoda })}
                  <Tasto pieno={false} onClick={() => setAnnullo(null)}>{t("Chiudi")}</Tasto>
                </Avviso>
              ) : (
                <Avviso tipo="giallo">
                  {t("Annullare la registrazione di {n}? Dopo potrai registrarla di nuovo", { n: `${t((x.tipo || x.nome.replace(/\s*\d{4}$/, "")))} ****${annullo.cifre || ""}` })}
                  <input style={{ ...st.campo, fontSize: 15, margin: "8px 0", color: C.text }} value={annullo.motivo || ""} maxLength={200}
                    onChange={(e) => setAnnullo({ ...annullo, motivo: e.target.value })} placeholder={t("Motivo (facoltativo)")} />
                  <div style={{ display: "flex", gap: 8 }}>
                    <Tasto colore={C.red} disabled={lavoro} onClick={annulla}>{lavoro ? t("Salvo…") : t("Sì, annulla")}</Tasto>
                    <Tasto pieno={false} disabled={lavoro} onClick={() => setAnnullo(null)}>{t("No")}</Tasto>
                  </div>
                </Avviso>
              )
            )}
            {aperto === x.nome && (
              <div>
                {erroreSpese && <Avviso tipo="ko">{erroreSpese}</Avviso>}
                {spese === null && <div style={st.piccolo}>{t("Caricamento...")}</div>}
                {spese && spese.length === 0 && !erroreSpese && <div style={st.piccolo}>{t("Nessuna spesa.")}</div>}
                {spese && spese.map((r, i) => (
                  <div key={r.id || i} style={{ padding: "6px 0", borderBottom: `1px solid ${C.border}`, fontSize: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>{dataIt(r.data_documento || r.data)} · {r.fornitore || r.fornitore_testo || ""}</span><b>{euroN(r.importo)}</b>
                    </div>
                    <div style={st.piccolo}>{r.numero ? `n. ${r.numero} · ` : ""}{r.persona || r.nome || ""}{r.stato ? ` · ${t(r.stato)}` : ""}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
