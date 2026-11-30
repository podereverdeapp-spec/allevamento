// v153 — «Acconto o caparra» dall'app (versione 403 del database; lettere del Tenente del 25/11 ore 12:31, 12:46 e 13:22).
// Ordine del Dott. Bizzarri del 25/11 ore 12:20 (al Tenente) e 13:34 (al Topo: «aggiornare l'app sezione spese»).
// Un solo punto con i NOMI delle funzioni del database e dei loro parametri.
// L'app non scrive mai nelle tabelle: archivio «cassa» + funzioni del database.
import { supabase } from "./supabase";
import { ARCHIVIO, CARTELLA, erroreDiRete } from "./spese_coda";

export const TIPI_ANTICIPO = [
  { valore: "acconto", nome: "Acconto", spiega: "Una parte del prezzo: la fattura arriva dopo." },
  { valore: "caparra", nome: "Caparra confirmatoria", spiega: "Garanzia dell'affare." },
  { valore: "caparra_penitenziale", nome: "Caparra penitenziale", spiega: "Prezzo per potersi tirare indietro." },
];
export const DOCUMENTI_ANTICIPO = [
  { valore: "preventivo", nome: "Preventivo" }, { valore: "proforma", nome: "Proforma" }, { valore: "offerta", nome: "Offerta" },
  { valore: "ordine", nome: "Ordine" }, { valore: "contratto", nome: "Contratto" }, { valore: "altro", nome: "Altro" },
];
export const eCaparra = (tipo) => tipo === "caparra" || tipo === "caparra_penitenziale";

// cartella dell'archivio: quella dello strumento, poi anno e mese della DATA DEL DOCUMENTO (lettera 13:22, punto 2)
const cartellaDi = (a) => {
  if (a.cartella) return a.cartella;
  if (CARTELLA[a.pagatoCon]) return CARTELLA[a.pagatoCon];
  const m = String(a.pagatoCon || "").match(/\b(\d{4})\b/);
  return m ? `CARTA ${m[1]}` : "CONTANTI";
};
const base = (a) => `${cartellaDi(a)}/${a.documentoData.slice(0, 4)}/${a.documentoData.slice(5, 7)}/${a.impronta}`;
export const percorsoDocumento = (a) => `${base(a)}.pdf`;
export const percorsoRicevuta = (a) => `${base(a)}-pagamento.${a.pagamentoTipo === "pdf" ? "pdf" : "jpg"}`;

const giaPresente = (err) => {
  const m = String((err && (err.message || err.error)) || ""), s = String((err && (err.statusCode || err.status)) || "");
  return s === "409" || /already exists|duplicate/i.test(m);
};
async function carica(percorso, byte, tipo) {
  const { error } = await supabase.storage.from(ARCHIVIO).upload(percorso, new Blob([byte], { type: tipo }), { contentType: tipo, upsert: false });
  if (error && !giaPresente(error)) throw error;
}
const messaggio = (e) => (e && (e.message || e.error)) || String(e);
const n2 = (x) => (x == null || x === "" ? null : Math.round(Number(x) * 100) / 100);

// ---------------------------------------------------------------- fornitori
// ricerca per nome (anche parziale) o per partita IVA
export async function cercaFornitori(testo) {
  const q = String(testo || "").trim();
  if (q.length < 2) return { elenco: [] };
  const cifre = q.replace(/\D/g, "");
  const pulito = q.replace(/[%,()]/g, " ");
  let r = supabase.from("ci_fornitori").select("id, nome, partita_iva, codice_fiscale, citta, attivo").order("nome").limit(20);
  r = cifre.length >= 5 ? r.or(`partita_iva.ilike.%${cifre}%,codice_fiscale.ilike.%${pulito}%`) : r.ilike("nome", `%${pulito}%`);
  const { data, error } = await r;
  if (error) return { elenco: [], errore: erroreDiRete(error) ? "rete" : messaggio(error) };
  return { elenco: (data || []).filter((f) => f.attivo !== false) };
}

// fornitore nuovo: { nome, partita_iva, codice_fiscale, nazione, email, pec, indirizzo, citta, provincia, cap, telefono }
// Restituisce { esito: "ok", id, nome, esisteva } | { esito: "rete" } | { esito: "errore", messaggio }
export async function fornitoreNuovo(f) {
  let r;
  try { r = await supabase.rpc("ci_fornitore_nuovo", { p: f }); } catch (e) { return erroreDiRete(e) ? { esito: "rete" } : { esito: "errore", messaggio: messaggio(e) }; }
  if (r.error) return erroreDiRete(r.error) ? { esito: "rete" } : { esito: "errore", messaggio: messaggio(r.error) };
  const d = r.data || {};
  return { esito: "ok", id: d.id, nome: d.nome, esisteva: !!d.esisteva };
}

// ---------------------------------------------------------------- già pagato sullo stesso documento
// { pagato, contanti, totale, anticipi } oppure null se non si legge
// firma della 403 (lettera del Tenente del 25/11 ore 13:36): fornitore, tipo, numero e data del documento
export async function affarePagato(fornitoreId, docTipo, numero, data) {
  if (!fornitoreId || !String(numero || "").trim() || !data) return null;
  const { data: d0, error } = await supabase.rpc("ci_affare_pagato", { p_fornitore: fornitoreId, p_doc_tipo: docTipo, p_numero: String(numero).trim(), p_data: data });
  const data_ = d0;
  if (error) return { errore: erroreDiRete(error) ? "rete" : messaggio(error) };
  const d = Array.isArray(data_) ? data_[0] : data_;
  return d || { pagato: 0, contanti: 0, totale: null, anticipi: 0 };
}

// ---------------------------------------------------------------- salvataggio
// Prima i file nell'archivio «cassa», poi ci_spesa_anticipo_registra.
// Restituisce { esito: "salvata", numero, codice } | { esito: "doppione", messaggio } | { esito: "rete" } | { esito: "errore", messaggio }
export function parametriAnticipo(a) {
  const p = {
    tipo: a.tipo,
    fornitore_id: a.fornitoreId,
    documento_tipo: a.documentoTipo,
    documento_numero: String(a.documentoNumero || "").trim(),
    documento_data: a.documentoData,
    documento_totale: n2(a.documentoTotale),
    consegna_prevista: eCaparra(a.tipo) ? a.consegnaPrevista || null : null,
    importo: n2(a.importo),
    pagato_con: a.pagatoCon,
    ora_pago: a.oraPago,
    pdf_percorso: percorsoDocumento(a),
    pdf_impronta: a.impronta,
    pagamento_percorso: a.pagamento ? percorsoRicevuta(a) : null,
    carta_letta: /^\d{4}$/.test(String(a.cartaLetta || "")) ? String(a.cartaLetta) : null,
    acquisto: String(a.acquisto || "").trim() || null,
    nota: String(a.nota || "").trim() || null,
    online: !!a.online,
    ordine_numero: a.online ? String(a.ordineNumero || "").trim() : null,
    venditore: a.online ? String(a.venditore || "").trim() : null,
  };
  if (a.confermaDoppione) p.conferma_doppione = a.confermaDoppione;
  return p;
}
export async function inviaAnticipo(a) {
  try {
    await carica(percorsoDocumento(a), a.pdf, "application/pdf");
    if (a.pagamento) await carica(percorsoRicevuta(a), a.pagamento, a.pagamentoTipo === "pdf" ? "application/pdf" : "image/jpeg");
  } catch (e) {
    if (erroreDiRete(e)) return { esito: "rete" };
    return { esito: "errore", messaggio: "L'archivio non ha accettato i file (" + messaggio(e) + ")" };
  }
  let r;
  try { r = await supabase.rpc("ci_spesa_anticipo_registra", { p: parametriAnticipo(a) }); }
  catch (e) { return erroreDiRete(e) ? { esito: "rete" } : { esito: "errore", messaggio: messaggio(e) }; }
  if (r.error) {
    if (erroreDiRete(r.error)) return { esito: "rete" };
    const m = messaggio(r.error);
    if (/^\s*DOPPIONE:/i.test(m)) return { esito: "doppione", messaggio: m.replace(/^\s*DOPPIONE:\s*/i, "") };
    return { esito: "errore", messaggio: m };
  }
  const d = Array.isArray(r.data) ? r.data[0] : r.data || {};
  return { esito: "salvata", numero: d.numero || d.id, codice: d.codice_attesa || null };
}

// ---------------------------------------------------------------- stato degli acconti della persona
// [{ spesa_id, anticipo_id, tipo, stato, esito, importo, residuo, documento, consegna_prevista, fornitore }]; null se non si legge
export async function mieSpeseAnticipi() {
  const { data, error } = await supabase.rpc("ci_mie_spese_anticipi");
  if (error) return null;
  return data || [];
}
