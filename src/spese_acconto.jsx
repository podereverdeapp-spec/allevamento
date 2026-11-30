/* eslint-disable react-hooks/exhaustive-deps */
// ============================================================================
// v153 — «Acconto o caparra»: soldi pagati a un fornitore PRIMA della fattura.
// Giro della lettera del Tenente del 25/11 ore 12:31, con le correzioni delle 12:46 e delle 13:22.
// 1 che cosa paghi → 2 con che cosa → 3 fornitore → 4 documento del fornitore → 5 pagamento → 6 riepilogo → 7 salvata.
// L'app non scrive nelle tabelle: archivio «cassa» + ci_fornitore_nuovo + ci_spesa_anticipo_registra.
// ============================================================================
import { useState, useEffect, useRef } from "react";
import { t } from "./i18n";
import { oggiRoma } from "./dateRoma";
import { md5 } from "./md5";
import { apriFoto, raddrizzaDaSolo, biancoNero, jpegDa, creaPdf, centesimi, euro, leggiTesto, leggiPdf } from "./scanner";
import { leggiPagamento, altraCarta, partitaIvaAccettabile } from "./spese_lettura";
import { caricaStrumenti as caricaElenco, cifreDi, cartaSocieta } from "./spese_strumenti";
import { TIPI_ANTICIPO, DOCUMENTI_ANTICIPO, eCaparra, cercaFornitori, fornitoreNuovo, affarePagato, inviaAnticipo } from "./spese_anticipo";

const C = { primary: "#5C3D1E", border: "#D4C4A8", muted: "#8B7355", red: "#C0392B", green: "#2E7D32",
  orange: "#E67E22", yellow: "#B7950B", blue: "#1F6FB2", text: "#2D1B0E" };
const SOLDI_PROPRI = ["Pagato da me", "La mia carta", "Carta di credito personale"];
const st = {
  scheda: { background: "#FFF", border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, margin: "10px 12px" },
  titolo: { fontSize: 16, fontWeight: 800, color: C.primary, margin: "0 0 8px" },
  etichetta: { display: "block", fontSize: 13, fontWeight: 700, color: C.text, margin: "10px 0 4px" },
  campo: { width: "100%", boxSizing: "border-box", padding: "12px 12px", fontSize: 17, border: `1.5px solid ${C.border}`, borderRadius: 10, background: "#FFF" },
  piccolo: { fontSize: 12, color: C.muted },
};
const dataIt = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
const euroN = (n) => (n == null ? "—" : euro(Math.round(Number(n) * 100)));

function Tasto({ children, onClick, colore = C.primary, pieno = true, disabled, grande }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ width: "100%", padding: grande ? "16px 12px" : "12px 12px", margin: "6px 0", fontSize: grande ? 17 : 15, fontWeight: 700,
        borderRadius: 12, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1,
        background: pieno ? colore : "#FFF", color: pieno ? "#FFF" : colore, border: `2px solid ${colore}` }}>
      {children}
    </button>
  );
}
function Avviso({ tipo = "info", children }) {
  const col = { ok: [C.green, "#E8F5E9"], ko: [C.red, "#FDECEA"], giallo: [C.yellow, "#FEF9E7"], info: [C.blue, "#EAF2FB"] }[tipo];
  return <div style={{ border: `1.5px solid ${col[0]}`, background: col[1], color: col[0], borderRadius: 10, padding: "10px 12px", fontSize: 14, fontWeight: 600, margin: "8px 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</div>;
}
function SceltaFile({ accept, capture, onFile, children, pieno = true, disabled }) {
  const rif = useRef(null);
  return (
    <>
      <input ref={rif} type="file" accept={accept} capture={capture} style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onFile(f); }} />
      <Tasto pieno={pieno} grande disabled={disabled} onClick={() => rif.current && rif.current.click()}>{children}</Tasto>
    </>
  );
}
function DuePossibilita({ onFile, disabled, scatta = "Scatta la foto" }) {
  return (
    <>
      <SceltaFile accept="image/*" capture="environment" onFile={onFile} disabled={disabled}>📷 {t(scatta)}</SceltaFile>
      <SceltaFile accept="image/*,application/pdf,.pdf" onFile={onFile} pieno={false} disabled={disabled}>📁 {t("Carica dal telefono")}</SceltaFile>
    </>
  );
}
function Campo({ etichetta, valore, onCambia, tipo = "text", inputMode, placeholder }) {
  return (
    <div>
      <label style={st.etichetta}>{t(etichetta)}</label>
      <input style={st.campo} type={tipo} inputMode={inputMode} value={valore ?? ""} placeholder={placeholder} onChange={(e) => onCambia(e.target.value)} />
    </div>
  );
}
const miniDa = (tela) => {
  const k = Math.min(1, 360 / Math.max(tela.width, tela.height));
  const m = document.createElement("canvas"); m.width = Math.round(tela.width * k); m.height = Math.round(tela.height * k);
  m.getContext("2d").drawImage(tela, 0, 0, m.width, m.height);
  return m.toDataURL("image/jpeg", 0.6);
};

const VUOTO = () => ({
  tipo: "", pagatoCon: "", cartella: "",
  fornitoreId: null, fornitoreNome: "",
  documentoTipo: "", documentoNumero: "", documentoData: oggiRoma(), documentoTotale: "", consegnaPrevista: "",
  online: false, ordineNumero: "", venditore: "",
  importo: "", acquisto: "", nota: "",
});
const FORNITORE_VUOTO = () => ({ nome: "", partita_iva: "", codice_fiscale: "", nazione: "IT", email: "", pec: "", indirizzo: "", citta: "", provincia: "", cap: "", telefono: "" });

// strumentoIniziale: nome dello strumento scelto al passo 1 delle spese (se è della società si tiene)
export default function AnticipoNuovo({ utente, strumentoIniziale, onChiudi, onFatto }) {
  const [passo, setPasso] = useState(1);
  const [a, setA] = useState(VUOTO());
  const cambia = (x) => setA((v) => ({ ...v, ...x }));
  const [strumenti, setStrumenti] = useState(null);
  const [lavoro, setLavoro] = useState("");
  const [errore, setErrore] = useState("");
  // passo 3
  const [cerca, setCerca] = useState("");
  const [trovati, setTrovati] = useState([]);
  const [nuovo, setNuovo] = useState(null);           // modulo «Fornitore nuovo»
  const [avvisoFornitore, setAvvisoFornitore] = useState("");
  // passo 4
  const [pagine, setPagine] = useState([]);           // [{ jpeg, w, h, anteprima }]
  const [pdf, setPdf] = useState(null);               // { byte, anteprima }
  // passo 5
  const [pagamento, setPagamento] = useState(null);   // { byte, tipo, anteprima, letto }
  // passo 6
  const [giaPagato, setGiaPagato] = useState(undefined);
  const [esito, setEsito] = useState(null);
  const [motivoDoppione, setMotivoDoppione] = useState("");
  const [oraPago] = useState(new Date().toISOString());

  useEffect(() => { (async () => {
    const r = await caricaElenco(utente);
    const soc = (r.elenco || []).filter((x) => !SOLDI_PROPRI.includes(x.nome));
    setStrumenti(soc);
    if (r.errore) setErrore(r.errore === "rete" ? t("Niente rete: riprova più tardi.") : r.errore);
    const ini = soc.find((x) => x.nome === strumentoIniziale);
    if (ini) cambia({ pagatoCon: ini.nome, cartella: ini.cartella || "" });
  })(); }, [utente]);

  const strumento = strumenti && strumenti.find((x) => x.nome === a.pagatoCon);
  const conCarta = !!a.pagatoCon && a.pagatoCon !== "Contanti";
  const cifreStrumento = strumento ? cifreDi(strumento) : null;
  const centImporto = centesimi(a.importo);
  const centTotale = centesimi(a.documentoTotale);

  // ------------------------------------------------------------------ passo 3: fornitore
  useEffect(() => {
    if (passo !== 3 || nuovo) return;
    let vivo = true;
    const h = setTimeout(async () => {
      const r = await cercaFornitori(cerca);
      if (!vivo) return;
      setTrovati(r.elenco);
      if (r.errore) setErrore(r.errore === "rete" ? t("Niente rete: riprova più tardi.") : r.errore);
    }, 350);
    return () => { vivo = false; clearTimeout(h); };
  }, [cerca, passo, nuovo]);
  const salvaFornitore = async () => {
    const f = nuovo;
    if (f.nome.trim().length < 2) return setErrore(t("Scrivi la ragione sociale esatta, come sul documento"));
    if (!f.partita_iva.trim() && !f.codice_fiscale.trim()) return setErrore(t("Scrivi la partita IVA oppure il codice fiscale"));
    if (f.partita_iva.trim() && (f.nazione || "IT").toUpperCase() === "IT" && !partitaIvaAccettabile(f.partita_iva)) return setErrore(t("Partita IVA non valida: correggila"));
    if (!f.email.trim() && !f.pec.trim() && !f.telefono.trim()) return setErrore(t("Scrivi almeno un contatto: mail, PEC o telefono"));
    setErrore(""); setLavoro(t("Salvo…"));
    const r = await fornitoreNuovo(f);
    setLavoro("");
    if (r.esito === "rete") return setErrore(t("Niente rete: riprova più tardi."));
    if (r.esito === "errore") return setErrore(r.messaggio);
    cambia({ fornitoreId: r.id, fornitoreNome: r.nome });
    setAvvisoFornitore(r.esisteva
      ? t("Questo fornitore c'era già con la stessa partita IVA: «{n}». Uso quello; i contatti che hai scritto non sono stati salvati.", { n: r.nome })
      : t("Fornitore nuovo salvato: «{n}».", { n: r.nome }));
    setNuovo(null); setPasso(4);
  };

  // ------------------------------------------------------------------ passo 4: documento del fornitore
  const nuovaPagina = async (file) => {
    setErrore("");
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
      if (file.size > 20 * 1024 * 1024) return setErrore(t("Il PDF supera 20 MB"));
      setLavoro(t("Apro il PDF…"));
      try {
        const byte = new Uint8Array(await file.arrayBuffer());
        const { pagine: pp } = await leggiPdf(byte);
        setPdf({ byte, anteprima: pp[0] ? miniDa(pp[0].tela) : null }); setPagine([]);
      } catch (e) { setErrore(t("Il PDF non si apre") + ": " + (e.message || e)); }
      setLavoro(""); return;
    }
    setLavoro(t("Raddrizzo la pagina…"));
    try {
      // v154 — biancoNero vuole i punti dell'immagine, non la tela (prima la foto del documento non passava mai)
      const tela = await raddrizzaDaSolo(await apriFoto(file));
      const dritta = tela.getContext("2d").getImageData(0, 0, tela.width, tela.height);
      const bn = biancoNero(dritta);
      const jpeg = await jpegDa(bn, 0.7);
      setPagine((p) => [...p, { jpeg, w: bn.width, h: bn.height, anteprima: miniDa(bn) }]); setPdf(null);
    } catch (e) { setErrore(t("La foto non si apre") + ": " + (e.message || e)); }
    setLavoro("");
  };
  const mancaDocumento = () => {
    if (!pdf && !pagine.length) return t("Fotografa il documento del fornitore (preventivo, ordine, proforma…)");
    if (!a.documentoTipo) return t("Scegli il tipo di documento");
    if (!a.documentoNumero.trim()) return t("Scrivi il numero del documento");
    if (!a.documentoData) return t("Scrivi la data del documento");
    if (a.documentoData > oggiRoma()) return t("La data del documento non può essere nel futuro");
    if (centTotale == null || centTotale <= 0) return t("Scrivi il totale del documento (quanto costa tutto)");
    if (eCaparra(a.tipo) && !a.consegnaPrevista) return t("Scrivi la data di consegna prevista");
    if (eCaparra(a.tipo) && a.consegnaPrevista < oggiRoma()) return t("La consegna prevista non può essere già passata");
    if (a.online && (!a.ordineNumero.trim() || !a.venditore.trim())) return t("Numero dell'ordine e venditore sono obbligatori");
    return "";
  };

  // ------------------------------------------------------------------ passo 5: pagamento
  const nuovoPagamento = async (file) => {
    setErrore(""); setLavoro(t("Leggo la ricevuta…"));
    try {
      let byte, tipo, testo, anteprima, sparso = "";
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
        byte = new Uint8Array(await file.arrayBuffer()); tipo = "pdf";
        const { pagine: pp } = await leggiPdf(byte);
        testo = pp.map((p) => p.testo).join("\n");
        if (testo.replace(/\s/g, "").length < 10) testo = (await Promise.all(pp.map((p) => leggiTesto(p.tela)))).join("\n");
        anteprima = pp[0] ? miniDa(pp[0].tela) : null;
      } else {
        const c = await raddrizzaDaSolo(await apriFoto(file, 1600));
        byte = await jpegDa(c, 0.8); tipo = "jpg";
        testo = await leggiTesto(c); sparso = await leggiTesto(c, "sparso");
        anteprima = miniDa(c);
      }
      const letto = leggiPagamento(testo, sparso);
      setPagamento({ byte, tipo, anteprima, letto });
      if (!centImporto && letto.cent != null) cambia({ importo: (letto.cent / 100).toFixed(2).replace(".", ",") });
    } catch (e) { setErrore(t("La ricevuta non si apre") + ": " + (e.message || e)); }
    setLavoro("");
  };
  const mancaPagamento = () => {
    if (centImporto == null || centImporto <= 0) return t("Scrivi l'importo pagato adesso");
    if (centTotale != null && centImporto > centTotale) return t("Paghi più del totale del documento: controlla");
    if (conCarta && !pagamento) return t("Con la carta serve la ricevuta del pagamento (POS o conferma del sito)");
    if (a.pagatoCon === "Contanti" && strumento && strumento.resta != null && centImporto > Math.round(Number(strumento.resta) * 100))
      return t("I contanti che hai in carico non bastano: per un acconto non si può mettere la differenza di tasca tua");
    return "";
  };
  const avvisiRicevuta = () => {
    const v = [];
    if (!pagamento) return v;
    const l = pagamento.letto || {};
    if (l.cent != null && centImporto != null && l.cent !== centImporto) v.push(t("La ricevuta dice {a}, tu hai scritto {b}: controlla", { a: euro(l.cent), b: euro(centImporto) }));
    if (cifreStrumento && altraCarta(l.cifre, cifreStrumento)) v.push(t("Questa ricevuta è della carta ****{c}: hai scelto lo strumento giusto?", { c: l.cifre }));
    return v;
  };

  // ------------------------------------------------------------------ passo 6: riepilogo
  useEffect(() => {
    if (passo !== 6) return;
    let vivo = true;
    setGiaPagato(undefined);
    affarePagato(a.fornitoreId, a.documentoTipo, a.documentoNumero, a.documentoData).then((r) => { if (vivo) setGiaPagato(r); });
    return () => { vivo = false; };
  }, [passo]);
  const documentoByte = () => pdf ? pdf.byte : creaPdf(pagine);
  const salva = async (conferma) => {
    if (lavoro) return;
    setErrore(""); setLavoro(t("Salvo…"));
    const byte = documentoByte();
    const cartaLetta = pagamento && pagamento.letto && pagamento.letto.cifre
      && (!cifreStrumento || pagamento.letto.cifre === cifreStrumento || altraCarta(pagamento.letto.cifre, cifreStrumento)) ? pagamento.letto.cifre : null;
    const r = await inviaAnticipo({
      ...a, importo: centImporto / 100, documentoTotale: centTotale / 100, oraPago,
      pdf: byte, impronta: md5(byte),
      pagamento: pagamento ? pagamento.byte : null, pagamentoTipo: pagamento ? pagamento.tipo : null,
      cartaLetta, confermaDoppione: conferma || null,
    });
    setLavoro("");
    if (r.esito === "rete") return setErrore(t("Niente rete: l'acconto NON è salvato. Riprova quando torna la rete (se avevi già premuto Salva, può uscire DOPPIONE: guarda prima in «Le mie spese»)."));
    setEsito(r);
    if (r.esito === "salvata") { setPasso(7); if (onFatto) onFatto(); }
  };

  // ------------------------------------------------------------------ disegno
  const barra = (
    <div style={{ display: "flex", gap: 4, margin: "10px 12px 0" }}>
      {[1, 2, 3, 4, 5, 6].map((n) => <div key={n} style={{ flex: 1, height: 6, borderRadius: 3, background: passo >= n ? C.orange : C.border }} />)}
    </div>
  );
  const piede = (
    <>
      {lavoro && <div style={{ margin: "0 12px" }}><Avviso tipo="info">⏳ {lavoro}</Avviso></div>}
      {errore && <div style={{ margin: "0 12px" }}><Avviso tipo="ko">{errore}</Avviso></div>}
      {passo < 7 && <div style={{ margin: "0 12px" }}><Tasto pieno={false} colore={C.red} onClick={onChiudi}>✖ {t("Esci dall'acconto")}</Tasto></div>}
    </>
  );
  const indietro = (n) => <Tasto pieno={false} onClick={() => { setErrore(""); setPasso(n); }}>← {t("Indietro")}</Tasto>;
  const nomeTipo = (v) => t((TIPI_ANTICIPO.find((x) => x.valore === v) || {}).nome || v);
  const nomeDoc = (v) => t((DOCUMENTI_ANTICIPO.find((x) => x.valore === v) || {}).nome || v);

  if (passo === 7 && esito) return (
    <div style={st.scheda}>
      <Avviso tipo="ok">✓ {t("Salvato: {t}, spesa n. {n}", { t: nomeTipo(a.tipo), n: esito.numero })}</Avviso>
      {esito.codice && <Avviso tipo="info">{t("Codice di attesa della banca: {c}", { c: esito.codice })}</Avviso>}
      <div style={st.piccolo}>{t("L'ufficio lo trova in «Anticipi in attesa di fattura»: quando arriva la fattura del fornitore, ci aggancia questo acconto.")}</div>
      <Tasto grande onClick={onChiudi}>{t("Fine")}</Tasto>
    </div>
  );

  if (passo === 1) return (
    <>{barra}
      <div style={st.scheda}>
        <div style={st.titolo}>💰 {t("Acconto o caparra")} · {t("Che cosa paghi?")}</div>
        <div style={st.piccolo}>{t("Soldi dati al fornitore PRIMA della fattura: in negozio, su un preventivo o un ordine, anche su internet.")}</div>
        {TIPI_ANTICIPO.map((x) => (
          <button key={x.valore} type="button" onClick={() => cambia({ tipo: x.valore })}
            style={{ width: "100%", textAlign: "left", padding: "12px", margin: "6px 0", borderRadius: 12, cursor: "pointer",
              border: `2px solid ${a.tipo === x.valore ? C.primary : C.border}`, background: a.tipo === x.valore ? C.primary : "#FFF", color: a.tipo === x.valore ? "#FFF" : C.text }}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{t(x.nome)}</div>
            <div style={{ fontSize: 13 }}>{t(x.spiega)}</div>
          </button>
        ))}
        <Tasto grande disabled={!a.tipo} onClick={() => setPasso(2)}>{t("Avanti")} →</Tasto>
      </div>{piede}</>
  );

  if (passo === 2) return (
    <>{barra}
      <div style={st.scheda}>
        <div style={st.titolo}>{t("Con che cosa paghi?")}</div>
        <div style={st.piccolo}>{t("Solo carte e contanti della società. Le carte personali non si usano per gli acconti.")}</div>
        {strumenti === null ? <div style={st.piccolo}>{t("Caricamento...")}</div> : !strumenti.length ? <Avviso tipo="giallo">{t("Non hai strumenti della società: chiedi all'ufficio.")}</Avviso> :
          strumenti.map((x) => (
            <button key={x.nome} type="button" onClick={() => cambia({ pagatoCon: x.nome, cartella: x.cartella || "" })}
              style={{ width: "100%", textAlign: "left", padding: "12px", margin: "6px 0", borderRadius: 12, cursor: "pointer",
                border: `2px solid ${a.pagatoCon === x.nome ? C.primary : C.border}`, background: a.pagatoCon === x.nome ? C.primary : "#FFF", color: a.pagatoCon === x.nome ? "#FFF" : C.text }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{t(x.nome)}</div>
              {x.resta != null && <div style={{ fontSize: 13 }}>{t("Resta")}: {euroN(x.resta)}</div>}
              {cartaSocieta(x) && x.esercente && <div style={{ fontSize: 13 }}>{x.esercente}</div>}
            </button>
          ))}
        <Tasto grande disabled={!a.pagatoCon} onClick={() => setPasso(3)}>{t("Avanti")} →</Tasto>
        {indietro(1)}
      </div>{piede}</>
  );

  if (passo === 3) return (
    <>{barra}
      <div style={st.scheda}>
        <div style={st.titolo}>{t("A chi paghi? (fornitore)")}</div>
        {!nuovo && <>
          <Campo etichetta="Cerca per nome o partita IVA" valore={cerca} onCambia={setCerca} placeholder={t("almeno 2 lettere")} />
          {trovati.map((f) => (
            <button key={f.id} type="button" onClick={() => { cambia({ fornitoreId: f.id, fornitoreNome: f.nome }); setAvvisoFornitore(""); setPasso(4); }}
              style={{ width: "100%", textAlign: "left", padding: "10px 12px", margin: "4px 0", borderRadius: 10, cursor: "pointer", background: a.fornitoreId === f.id ? "#F5F0E8" : "#FFF", border: `1.5px solid ${C.border}`, color: C.text }}>
              <div style={{ fontWeight: 800 }}>{f.nome}</div>
              <div style={st.piccolo}>{[f.partita_iva, f.codice_fiscale, f.citta].filter(Boolean).join(" · ")}</div>
            </button>
          ))}
          {cerca.trim().length >= 2 && !trovati.length && <div style={st.piccolo}>{t("Nessun fornitore trovato.")}</div>}
          <Tasto pieno={false} onClick={() => { setErrore(""); setNuovo({ ...FORNITORE_VUOTO(), nome: cerca.trim() && !/^\d+$/.test(cerca.trim()) ? cerca.trim() : "", partita_iva: /^\d{11}$/.test(cerca.trim()) ? cerca.trim() : "" }); }}>➕ {t("Fornitore nuovo")}</Tasto>
        </>}
        {nuovo && <>
          <Avviso tipo="giallo">{t("Scrivi i dati esatti, come sono sul documento del fornitore. Serve almeno un contatto: mail, PEC o telefono.")}</Avviso>
          <Campo etichetta="Ragione sociale" valore={nuovo.nome} onCambia={(v) => setNuovo({ ...nuovo, nome: v })} />
          <Campo etichetta="Partita IVA" valore={nuovo.partita_iva} inputMode="numeric" onCambia={(v) => setNuovo({ ...nuovo, partita_iva: v })} />
          <Campo etichetta="Codice fiscale (se non c'è la partita IVA)" valore={nuovo.codice_fiscale} onCambia={(v) => setNuovo({ ...nuovo, codice_fiscale: v.toUpperCase() })} />
          <Campo etichetta="Nazione (IT per l'Italia)" valore={nuovo.nazione} onCambia={(v) => setNuovo({ ...nuovo, nazione: v.toUpperCase().slice(0, 2) })} />
          <Campo etichetta="Mail" tipo="email" valore={nuovo.email} onCambia={(v) => setNuovo({ ...nuovo, email: v })} />
          <Campo etichetta="PEC" tipo="email" valore={nuovo.pec} onCambia={(v) => setNuovo({ ...nuovo, pec: v })} />
          <Campo etichetta="Telefono" tipo="tel" valore={nuovo.telefono} onCambia={(v) => setNuovo({ ...nuovo, telefono: v })} />
          <Campo etichetta="Indirizzo" valore={nuovo.indirizzo} onCambia={(v) => setNuovo({ ...nuovo, indirizzo: v })} />
          <Campo etichetta="Città" valore={nuovo.citta} onCambia={(v) => setNuovo({ ...nuovo, citta: v })} />
          <Campo etichetta="Provincia" valore={nuovo.provincia} onCambia={(v) => setNuovo({ ...nuovo, provincia: v.toUpperCase().slice(0, 2) })} />
          <Campo etichetta="CAP" valore={nuovo.cap} inputMode="numeric" onCambia={(v) => setNuovo({ ...nuovo, cap: v.replace(/\D/g, "").slice(0, 5) })} />
          <Tasto grande colore={C.green} disabled={!!lavoro} onClick={salvaFornitore}>💾 {t("Salva il fornitore")}</Tasto>
          <Tasto pieno={false} onClick={() => { setErrore(""); setNuovo(null); }}>← {t("Torna alla ricerca")}</Tasto>
        </>}
        {!nuovo && indietro(2)}
      </div>{piede}</>
  );

  if (passo === 4) {
    const manca = mancaDocumento();
    return (
      <>{barra}
        <div style={st.scheda}>
          <div style={st.titolo}>{t("Documento del fornitore")}</div>
          {avvisoFornitore && <Avviso tipo={/c'era già/.test(avvisoFornitore) ? "giallo" : "ok"}>{avvisoFornitore}</Avviso>}
          <div style={st.piccolo}>{t("Fornitore")}: <b>{a.fornitoreNome}</b></div>
          <div style={st.piccolo}>{t("Preventivo, ordine, conferma d'ordine o proforma: fotografa tutte le pagine, oppure carica il PDF.")}</div>
          {(pagine.length > 0 || pdf) && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>
              {pdf ? <img src={pdf.anteprima} alt="" style={{ height: 90, border: `1px solid ${C.border}` }} /> : pagine.map((p, i) => <img key={i} src={p.anteprima} alt="" style={{ height: 90, border: `1px solid ${C.border}` }} />)}
            </div>
          )}
          <DuePossibilita onFile={nuovaPagina} disabled={!!lavoro} scatta={pagine.length ? "Aggiungi una pagina" : "Scatta la foto"} />
          {(pagine.length > 0 || pdf) && <Tasto pieno={false} colore={C.red} onClick={() => { setPagine([]); setPdf(null); }}>{t("Rifai le foto")}</Tasto>}
          <label style={st.etichetta}>{t("Tipo di documento")}</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {DOCUMENTI_ANTICIPO.map((x) => (
              <button key={x.valore} type="button" onClick={() => cambia({ documentoTipo: x.valore })}
                style={{ padding: "12px 6px", fontSize: 15, fontWeight: 700, borderRadius: 12, cursor: "pointer",
                  border: `2px solid ${a.documentoTipo === x.valore ? C.primary : C.border}`, background: a.documentoTipo === x.valore ? C.primary : "#FFF", color: a.documentoTipo === x.valore ? "#FFF" : C.text }}>{t(x.nome)}</button>
            ))}
          </div>
          <Campo etichetta="Numero del documento" valore={a.documentoNumero} onCambia={(v) => cambia({ documentoNumero: v })} />
          <Campo etichetta="Data del documento" tipo="date" valore={a.documentoData} onCambia={(v) => cambia({ documentoData: v })} />
          <Campo etichetta="Totale del documento (quanto costa tutto l'affare)" valore={a.documentoTotale} inputMode="decimal" onCambia={(v) => cambia({ documentoTotale: v })} />
          <div style={st.piccolo}>{t("Se hai già pagato una rata su questo documento, scrivi lo stesso totale.")}</div>
          {eCaparra(a.tipo) && <Campo etichetta="Data di consegna prevista" tipo="date" valore={a.consegnaPrevista} onCambia={(v) => cambia({ consegnaPrevista: v })} />}
          <label style={{ ...st.etichetta, display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={a.online} onChange={(e) => cambia({ online: e.target.checked })} style={{ width: 22, height: 22 }} /> {t("Ordine su internet")}
          </label>
          {a.online && <>
            <Campo etichetta="Numero dell'ordine" valore={a.ordineNumero} onCambia={(v) => cambia({ ordineNumero: v })} />
            <Campo etichetta="Sito o venditore (per esempio Amazon)" valore={a.venditore} onCambia={(v) => cambia({ venditore: v })} />
          </>}
          {manca && (pagine.length > 0 || pdf) && <div style={{ color: C.red, fontSize: 13, fontWeight: 700, marginTop: 6 }}>{manca}</div>}
          <Tasto grande disabled={!!manca || !!lavoro} onClick={() => setPasso(5)}>{t("Avanti")} →</Tasto>
          {indietro(3)}
        </div>{piede}</>
    );
  }

  if (passo === 5) {
    const manca = mancaPagamento();
    return (
      <>{barra}
        <div style={st.scheda}>
          <div style={st.titolo}>{t("Quanto paghi adesso")}</div>
          <Campo etichetta="Importo pagato adesso" valore={a.importo} inputMode="decimal" onCambia={(v) => cambia({ importo: v })} />
          <div style={st.piccolo}>{t("Totale del documento")}: {centTotale != null ? euro(centTotale) : "—"}</div>
          {conCarta ? <>
            <label style={st.etichetta}>{t("Ricevuta del pagamento (obbligatoria con la carta)")}</label>
            <div style={st.piccolo}>{t("Ricevuta del POS, oppure conferma di pagamento del sito.")}</div>
            {pagamento && pagamento.anteprima && <img src={pagamento.anteprima} alt="" style={{ height: 110, border: `2px solid ${C.blue}`, borderRadius: 6, margin: "6px 0" }} />}
            <DuePossibilita onFile={nuovoPagamento} disabled={!!lavoro} scatta={pagamento ? "Rifai la foto" : "Scatta la foto"} />
            {avvisiRicevuta().map((v, i) => <Avviso key={i} tipo="ko">⚠ {v}</Avviso>)}
          </> : <Avviso tipo="info">{t("Pagamento in contanti: niente ricevuta della banca. Fatti dare una ricevuta dal fornitore e fotografala insieme al documento.")}</Avviso>}
          <Campo etichetta="Che cosa compri (facoltativo)" valore={a.acquisto} onCambia={(v) => cambia({ acquisto: v })} />
          <Campo etichetta="Nota (facoltativa)" valore={a.nota} onCambia={(v) => cambia({ nota: v })} />
          {manca && <div style={{ color: C.red, fontSize: 13, fontWeight: 700, marginTop: 6 }}>{manca}</div>}
          <Tasto grande disabled={!!manca || !!lavoro} onClick={() => setPasso(6)}>{t("Avanti")} →</Tasto>
          {indietro(4)}
        </div>{piede}</>
    );
  }

  // passo 6: riepilogo
  const pagatoPrima = giaPagato && !giaPagato.errore ? Math.round(Number(giaPagato.pagato || 0) * 100) : null;
  const resta = pagatoPrima != null && centTotale != null && centImporto != null ? centTotale - pagatoPrima - centImporto : null;
  const righe = [
    [t("Che cosa"), nomeTipo(a.tipo)],
    [t("Con"), t(a.pagatoCon)],
    [t("Fornitore"), a.fornitoreNome],
    [t("Documento"), `${nomeDoc(a.documentoTipo)} n. ${a.documentoNumero} ${t("del")} ${dataIt(a.documentoData)}`],
    ...(eCaparra(a.tipo) ? [[t("Consegna prevista"), dataIt(a.consegnaPrevista)]] : []),
    ...(a.online ? [[t("Ordine su internet"), `${a.ordineNumero} · ${a.venditore}`]] : []),
    [t("Totale del documento"), centTotale != null ? euro(centTotale) : "—"],
    [t("Già pagato su questo documento"), giaPagato === undefined ? t("Caricamento...") : pagatoPrima == null ? t("non letto") : euro(pagatoPrima)],
    [t("Adesso"), centImporto != null ? euro(centImporto) : "—"],
    [t("Resta da pagare"), resta == null ? "—" : euro(resta)],
  ];
  const documentoGiaSalvato = esito && esito.esito === "errore" && /già salvato/i.test(esito.messaggio || "");
  return (
    <>{barra}
      <div style={st.scheda}>
        <div style={st.titolo}>{t("Riepilogo")}</div>
        {righe.map(([e, v]) => (
          <div key={e} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "9px 2px", borderBottom: `1px solid ${C.border}` }}>
            <span style={{ color: C.muted, fontSize: 14 }}>{e}</span><b style={{ fontSize: 15, textAlign: "right" }}>{v}</b>
          </div>
        ))}
        {resta != null && resta < 0 && <Avviso tipo="ko">{t("Con questo pagamento si supera il totale del documento: controlla.")}</Avviso>}
        {esito && esito.esito === "errore" && <Avviso tipo="ko">{esito.messaggio}</Avviso>}
        {documentoGiaSalvato && <Avviso tipo="giallo">{t("Questo è il documento di un pagamento già registrato. Per la seconda rata fotografa la ricevuta della rata, oppure il preventivo con scritta sopra la nota della rata, e rifai il passo del documento.")}</Avviso>}
        {esito && esito.esito === "doppione" && <>
          <Avviso tipo="ko">DOPPIONE: {esito.messaggio}</Avviso>
          <div style={st.piccolo}>{t("Se sei sicuro che è un pagamento diverso, scrivi il motivo e salva di nuovo.")}</div>
          <input style={st.campo} value={motivoDoppione} maxLength={300} onChange={(e) => setMotivoDoppione(e.target.value)} placeholder={t("Motivo")} />
          <Tasto colore={C.orange} disabled={motivoDoppione.trim().length < 5 || !!lavoro} onClick={() => salva(motivoDoppione.trim())}>{t("Salva lo stesso")}</Tasto>
        </>}
        {documentoGiaSalvato && <Tasto pieno={false} onClick={() => { setEsito(null); setPagine([]); setPdf(null); setPasso(4); }}>📷 {t("Rifai il documento")}</Tasto>}
        {!(esito && esito.esito === "doppione") && <Tasto grande colore={C.green} disabled={!!lavoro} onClick={() => salva(null)}>💾 {t("Salva")}</Tasto>}
        {indietro(5)}
      </div>{piede}</>
  );
}
