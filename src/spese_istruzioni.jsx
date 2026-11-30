// v154 — «📖 Istruzioni» della sezione Spese (ordine del Dott. Bizzarri 30/11 16:20 e 21:17).
// Un percorso per ogni cosa da fare; una schermata alla volta, con il riquadro arancione dove toccare.
// Le immagini sono in spese_istruzioni_immagini.js (schermate della 154 con dati di esempio), caricate solo all'apertura;
// se il file è vuoto, la guida mostra solo le frasi.
// I testi passano da t(): traduzioni in lingue/en.js e lingue/pa.js.
// Il percorso «Ho comprato su internet» NON c'è: regole sospese (lettere del Tenente 30/11 19:47 e 20:13).
import { useState, useEffect } from "react";
import { t } from "./i18n";

const C = { primary: "#5C3D1E", border: "#D4C4A8", muted: "#8B7355", bg: "#F5F0E8", red: "#C0392B", green: "#2E7D32", orange: "#E8590C", text: "#2D1B0E" };

export const PERCORSI = [
 {
  "id": "contanti",
  "titolo": "Ho pagato in contanti",
  "icona": "💶",
  "sotto": "Scontrino, fattura o ricevuta pagati con i contanti della società",
  "passi": [
   {
    "img": "guida_spese_contanti_01.webp",
    "testo": "Apri la scheda «Nuova spesa».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_02.webp",
    "testo": "Tocca «Contanti».",
    "nota": "Se i contanti non bastano e metti tu il resto, tocca «Contanti + resto pagato da me»: ti sarà rimborsato.",
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_03.webp",
    "testo": "Tocca «Pago».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_04.webp",
    "testo": "Tocca il tipo di documento che ti hanno dato. Qui è uno scontrino.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_05.webp",
    "testo": "Tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_06.webp",
    "testo": "Tocca «Scatta la foto» e fotografa lo scontrino intero, ben dritto.",
    "nota": "Hai già la foto o un PDF? Usa «Carica dal telefono».",
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_07.webp",
    "testo": "Guarda i 4 pallini gialli: devono stare sugli angoli dello scontrino. Poi tocca «Conferma la pagina».",
    "nota": "Se un pallino è fuori posto, spostalo con il dito.",
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_08.webp",
    "testo": "Tocca «Leggi i dati». L'app legge lo scontrino da sola.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_09.webp",
    "testo": "Controlla l'importo con lo scontrino in mano.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_10.webp",
    "testo": "Scritta rossa? Hai scritto un numero diverso dallo scontrino. Correggilo.",
    "nota": null,
    "tipo": "errore"
   },
   {
    "img": "guida_spese_contanti_11.webp",
    "testo": "Tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_12.webp",
    "testo": "Questo è quello che hai comprato, letto dallo scontrino. Se va bene tocca «Ok».",
    "nota": "Se non va bene tocca «Scrivo io» e scrivi con parole tue.",
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_13.webp",
    "testo": "Una cosa che si tocca? Tocca «Un bene». Un lavoro (riparazione, trasporto)? Tocca «Un servizio».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_14.webp",
    "testo": "Tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_15.webp",
    "testo": "Fotografa la cosa che hai comprato.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_16.webp",
    "testo": "Tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_17.webp",
    "testo": "Controlla tutto. Se vuoi, scrivi una nota (per esempio: per il recinto dei suini).",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_18.webp",
    "testo": "Tocca «Salva».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_contanti_19.webp",
    "testo": "Fatto. La spesa è salvata con il suo numero.",
    "nota": "Se dice «rete assente», non rifarla: parte da sola quando torna la rete.",
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "carta",
  "titolo": "Ho pagato con la carta della società",
  "icona": "💳",
  "sotto": "Al negozio con il bancomat o la carta della società",
  "passi": [
   {
    "img": "guida_spese_carta_01.webp",
    "testo": "Apri «Nuova spesa» e tocca la carta che hai usato.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_carta_02.webp",
    "testo": "Tocca «Pago».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_carta_03.webp",
    "testo": "Tocca il tipo di documento, poi «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_carta_04.webp",
    "testo": "Fotografa lo scontrino come per i contanti, poi tocca «Leggi i dati».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_carta_05.webp",
    "testo": "Controlla i dati e tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_carta_06.webp",
    "testo": "Ora fotografa lo scontrino del POS, quello della carta.",
    "nota": "Chiedilo sempre alla cassa: senza non si va avanti.",
    "tipo": null
   },
   {
    "img": "guida_spese_carta_07.webp",
    "testo": "Scritta rossa: la ricevuta è di un'altra spesa (70 € invece di 23,40 €). Tocca «Rifai la ricevuta» e fotografa quella giusta.",
    "nota": null,
    "tipo": "errore"
   },
   {
    "img": "guida_spese_carta_08.webp",
    "testo": "Nessuna scritta rossa: va bene. Tocca «Avanti» e continua come per i contanti (che cosa hai comprato, foto, Salva).",
    "nota": null,
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "acconto",
  "titolo": "Ho pagato un acconto o una caparra",
  "icona": "💰",
  "sotto": "Soldi dati al fornitore prima della fattura",
  "passi": [
   {
    "img": "guida_spese_acconto_01.webp",
    "testo": "In «Nuova spesa» scegli come paghi, tocca «Pago», poi tocca «Acconto o caparra».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_02.webp",
    "testo": "Tocca «Acconto» (una parte del prezzo). Se non sei sicuro, chiedi all'ufficio.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_03.webp",
    "testo": "Tocca la carta o i contanti della società che usi, poi «Avanti».",
    "nota": "Per un acconto non puoi mettere soldi tuoi.",
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_04.webp",
    "testo": "Scrivi il nome del fornitore e tocca quello giusto.",
    "nota": "Non c'è? Tocca «Fornitore nuovo» e scrivi i dati come sono sul documento.",
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_05.webp",
    "testo": "Fotografa l'ordine o il preventivo (tutte le pagine).",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_06.webp",
    "testo": "Tocca che documento è. Qui «Ordine».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_07.webp",
    "testo": "Scrivi numero e data del documento e il totale di TUTTO l'ordine: qui 2.000 €.",
    "nota": "Non scrivere qui quello che paghi oggi.",
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_08.webp",
    "testo": "Scrivi quanto paghi oggi: qui 500 €.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_09.webp",
    "testo": "Fotografa lo scontrino del POS, poi tocca «Avanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_10.webp",
    "testo": "L'app fa il conto: 2.000 − 500 = 1.500 € ancora da pagare. Tocca «Salva».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_acconto_11.webp",
    "testo": "Fatto. Quando arriva la fattura, la collega l'ufficio. Tu non devi fare altro.",
    "nota": null,
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "prelievo",
  "titolo": "Ho prelevato contanti al bancomat",
  "icona": "🏧",
  "sotto": "Con una carta della società",
  "passi": [
   {
    "img": "guida_spese_prelievo_01.webp",
    "testo": "Apri la scheda «I miei contanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_prelievo_02.webp",
    "testo": "Tocca «Prelievo con una carta della società».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_prelievo_03.webp",
    "testo": "Scegli la carta con cui hai prelevato.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_prelievo_04.webp",
    "testo": "Tocca «Scatta la foto» e fotografa la ricevuta del bancomat.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_prelievo_05.webp",
    "testo": "L'app legge la ricevuta e scrive da sola importo e data. Controlla.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_prelievo_06.webp",
    "testo": "Scritta rossa? L'importo non è quello della ricevuta. Correggilo.",
    "nota": null,
    "tipo": "errore"
   },
   {
    "img": "guida_spese_prelievo_07.webp",
    "testo": "Tocca «Registra». I contanti risultano in mano a te.",
    "nota": "Il prelievo non è una spesa. Le spese le registri dopo, una per una, con «Contanti».",
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "consegna",
  "titolo": "Devo dare o restituire contanti",
  "icona": "🤝",
  "sotto": "A un collega o all'ufficio",
  "passi": [
   {
    "img": "guida_spese_consegna_01.webp",
    "testo": "In «I miei contanti» tocca «Consegna a un'altra persona».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_consegna_02.webp",
    "testo": "Scegli a chi dai i soldi. Per restituirli all'ufficio scegli chi tiene la cassa.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_consegna_03.webp",
    "testo": "Scrivi quanto dai e tocca «Registra».",
    "nota": "Conta solo quando l'altra persona conferma di averli ricevuti.",
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "ricevere",
  "titolo": "Mi hanno dato dei contanti",
  "icona": "📥",
  "sotto": "Confermare di averli ricevuti",
  "passi": [
   {
    "img": "guida_spese_ricevere_01.webp",
    "testo": "Apri «I miei contanti».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_ricevere_02.webp",
    "testo": "Conta i soldi. Se tornano, tocca «Confermo di averli ricevuti».",
    "nota": null,
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "domanda",
  "titolo": "L'ufficio mi ha fatto una domanda",
  "icona": "❓",
  "sotto": "Il numero rosso su «Le mie spese»",
  "passi": [
   {
    "img": "guida_spese_domanda_01.webp",
    "testo": "Il numero rosso dice che l'ufficio ha una domanda. Apri «Le mie spese».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_domanda_02.webp",
    "testo": "Tocca la spesa con il bollino arancione «Da chiarire».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_domanda_03.webp",
    "testo": "Leggi la domanda dell'ufficio.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_domanda_04.webp",
    "testo": "Scrivi la risposta e tocca «Invia la risposta».",
    "nota": "Se la foto non si leggeva, usa «Rifai la foto».",
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "annulla",
  "titolo": "Ho sbagliato una spesa",
  "icona": "✖️",
  "sotto": "Annullarla e rifarla giusta",
  "passi": [
   {
    "img": "guida_spese_annulla_01.webp",
    "testo": "In «Le mie spese» tocca la spesa sbagliata.",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_annulla_02.webp",
    "testo": "Tocca «Annulla questa spesa».",
    "nota": "Si può solo se è ancora «Da controllare» e pagata con la carta. Se era in contanti, chiedi all'ufficio.",
    "tipo": null
   },
   {
    "img": "guida_spese_annulla_03.webp",
    "testo": "Scrivi perché e tocca «Conferma l'annullamento». Poi registra di nuovo la spesa giusta.",
    "nota": null,
    "tipo": "fatto"
   }
  ]
 },
 {
  "id": "nuova_carta",
  "titolo": "Mi hanno dato una carta della società",
  "icona": "🆕",
  "sotto": "Registrarla nell'app",
  "passi": [
   {
    "img": "guida_spese_nuova_carta_01.webp",
    "testo": "Apri «Strumenti di pagamento».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_nuova_carta_02.webp",
    "testo": "Tocca «Registra uno strumento della società».",
    "nota": null,
    "tipo": null
   },
   {
    "img": "guida_spese_nuova_carta_03.webp",
    "testo": "Tocca il tipo di carta, scrivi la banca e le ultime 4 cifre. Poi «Avanti».",
    "nota": "Solo carte della società. Mai la tua carta personale.",
    "tipo": null
   },
   {
    "img": "guida_spese_nuova_carta_04.webp",
    "testo": "Guarda la carta che hai in mano: le 4 cifre sono giuste? Tocca «Salva».",
    "nota": null,
    "tipo": "fatto"
   }
  ]
 }
];

const RICORDA = [
  "Registra la spesa subito, appena paghi.",
  "Scritta rossa? Qualcosa non torna: controlla prima di andare avanti.",
  "Niente rete? La spesa resta nel telefono e parte da sola. Non rifarla.",
  "Hai sbagliato? Non si corregge: si annulla e si rifà.",
];

export default function IstruzioniSpese({ onChiudi }) {
  const [c, setC] = useState(null);
  const [i, setI] = useState(0);
  const [img, setImg] = useState(null);
  useEffect(() => { let vivo = true; import("./spese_istruzioni_immagini").then((m) => { if (vivo) setImg(m.default); }); return () => { vivo = false; }; }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [c, i]);

  const fondo = { position: "fixed", inset: 0, zIndex: 1000, background: C.bg, overflowY: "auto", WebkitOverflowScrolling: "touch" };
  const corpo = { maxWidth: 520, margin: "0 auto", padding: "14px 14px 30px" };
  const tasto = (pieno) => ({ padding: "15px 10px", borderRadius: 14, fontSize: 17, fontWeight: 700, cursor: "pointer", border: `2px solid ${C.primary}`, background: pieno ? C.primary : "#FFF", color: pieno ? "#FFF" : C.primary });

  if (!c) return (
    <div style={fondo}>
      <div style={corpo}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 24, fontWeight: 800, color: C.primary }}>📖 {t("Istruzioni")}</div>
          <button type="button" onClick={onChiudi} style={{ ...tasto(false), padding: "8px 14px", fontSize: 15 }}>✕ {t("Chiudi")}</button>
        </div>
        <div style={{ fontSize: 15, color: C.muted, margin: "4px 0 14px" }}>{t("Una schermata alla volta. Il riquadro arancione ti dice dove toccare.")}</div>
        <div style={{ fontSize: 19, fontWeight: 800, color: C.text, margin: "6px 0 10px" }}>{t("Che cosa devi fare?")}</div>
        {PERCORSI.map((x) => (
          <button key={x.id} type="button" onClick={() => { setC(x); setI(0); }}
            style={{ display: "grid", gridTemplateColumns: "44px 1fr 16px", gap: 10, alignItems: "center", width: "100%", textAlign: "left", padding: "13px 12px", margin: "0 0 9px", borderRadius: 14, border: `2px solid ${C.border}`, background: "#FFF", color: C.text, cursor: "pointer" }}>
            <span style={{ fontSize: 28, textAlign: "center" }}>{x.icona}</span>
            <span><b style={{ display: "block", fontSize: 17 }}>{t(x.titolo)}</b><span style={{ display: "block", fontSize: 14, color: C.muted }}>{t(x.sotto)}</span></span>
            <span style={{ fontSize: 20, color: C.muted }}>›</span>
          </button>
        ))}
        <div style={{ background: "#FFF", border: `1px solid ${C.border}`, borderRadius: 14, padding: "12px 14px", marginTop: 14 }}>
          <div style={{ fontWeight: 800, marginBottom: 6 }}>{t("Ricorda sempre")}</div>
          {RICORDA.map((r) => <div key={r} style={{ fontSize: 15, margin: "4px 0" }}>• {t(r)}</div>)}
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 14 }}>{t("Schermate dell'app con dati di esempio.")}</div>
      </div>
    </div>
  );

  const p = c.passi[i];
  const colore = p.tipo === "errore" ? C.red : p.tipo === "fatto" ? C.green : C.text;
  return (
    <div style={fondo}>
      <div style={corpo}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <button type="button" onClick={() => setC(null)} style={{ ...tasto(false), padding: "8px 14px", fontSize: 15, whiteSpace: "nowrap", flex: "none" }}>← {t("Elenco")}</button>
          <span style={{ fontWeight: 800, fontSize: 16, color: C.text }}>{c.icona} {t(c.titolo)}</span>
        </div>
        <div style={{ display: "flex", gap: 4, marginBottom: 10 }}>{c.passi.map((_, k) => <span key={k} style={{ flex: 1, height: 6, borderRadius: 3, background: k <= i ? C.primary : C.border }} />)}</div>
        {img && img[p.img] && (
          <div style={{ border: `7px solid ${p.tipo === "errore" ? C.red : "#2a2420"}`, borderRadius: 24, overflow: "hidden", background: "#F5EFE6", aspectRatio: "390 / 470" }}>
            <img src={img[p.img]} alt={t(p.testo)} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        )}
        <div style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.3, color: colore, margin: "12px 0 8px" }}>
          {p.tipo === "fatto" ? "✓ " : p.tipo === "errore" ? "⚠ " : <span style={{ display: "inline-flex", width: 30, height: 30, borderRadius: 15, background: C.orange, color: "#FFF", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 800, marginRight: 8, verticalAlign: 3 }}>{i + 1}</span>}
          {t(p.testo)}
        </div>
        {p.nota && <div style={{ background: "#FFF5D6", borderLeft: "5px solid #C9A227", borderRadius: 10, padding: "10px 12px", fontSize: 16, margin: "0 0 8px" }}>{t(p.nota)}</div>}
        <div style={{ fontSize: 13, color: C.muted }}>{t("Passo {a} di {b}", { a: i + 1, b: c.passi.length })}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10, marginTop: 12 }}>
          <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} style={{ ...tasto(false), opacity: i === 0 ? 0.35 : 1 }}>← {t("Indietro")}</button>
          <button type="button" onClick={() => (i < c.passi.length - 1 ? setI(i + 1) : setC(null))} style={tasto(true)}>{i < c.passi.length - 1 ? t("Avanti") + " →" : t("Finito") + " ✓"}</button>
        </div>
      </div>
    </div>
  );
}
