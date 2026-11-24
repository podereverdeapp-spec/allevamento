// v150 — «Spese pagate»: strumenti di pagamento (versione 392 del database).
// Un solo punto in cui stanno i NOMI delle funzioni del database e dei loro parametri:
// quando arrivano le firme del Tenente si cambia SOLO la tabella FUNZIONI qui sotto.
// L'app non scrive mai nelle tabelle: chiama le funzioni.
import { supabase } from "./supabase";
import { erroreDiRete, elencoCoda } from "./spese_coda";

// ---------------------------------------------------------------- nomi e parametri: firme definitive della 392
// (lettera del Tenente del 21/11 ore 02:55; prima, nomi provvisori del 20/11 ore 22:46)
export const FUNZIONI = {
  registra: { nome: "ci_spese_strumento_registra", parametri: (x) => ({ p_tipo: x.tipo, p_esercente: x.esercente, p_ultime_cifre: x.cifre }) },
  annulla: { nome: "ci_spese_strumento_annulla", parametri: (x) => (x.motivo ? { p_nome: x.strumento, p_motivo: x.motivo } : { p_nome: x.strumento }) },
  prelievo: {
    nome: "ci_prelievo_registra",
    parametri: (x) => ({ p_data: x.data, p_importo: x.importo, p_foto_percorso: x.foto, p_nota: x.nota, p_strumento: x.strumento }),
  },
};

// rifiuti per cui la persona deve scegliere un altro strumento (lettera 21/11 02:55, punto 6.1)
export const DA_CAMBIARE = /non è attivo|Non sei abilitato a usare/i;

export const TIPI_STRUMENTO = ["Carta di debito", "Carta prepagata", "Carta di credito"];
export const SOLDI_PROPRI = ["Pagato da me", "La mia carta", "Carta di credito personale"];

// cifre di una carta: dal database (ultime_cifre); finché la 392 non c'è, dal nome («Carta di debito 1894»)
export const cifreDi = (x) => {
  if (!x) return null;
  if (typeof x === "object") {
    if (x.ultime_cifre) return String(x.ultime_cifre);
    if (SOLDI_PROPRI.includes(x.nome) || x.nome === "Contanti") return null;
    x = x.nome;
  }
  const m = String(x || "").match(/\b(\d{4})\b/);
  return m ? m[1] : null;
};
// carta della società (si può usare per un prelievo, chiede la ricevuta del POS)
export const cartaSocieta = (x) => !!x && x.nome !== "Contanti" && !SOLDI_PROPRI.includes(x.nome) && !!cifreDi(x);

// soglia dell'avviso giallo: dal database (soglia_gialla); finché la 392 non c'è, solo la 1894 a 1.600 € (decisione del 12/11)
export const sogliaGialla = (x) => {
  if (!x) return null;
  if (x.soglia_gialla != null) return Number(x.soglia_gialla);
  if ("soglia_gialla" in x) return null;
  return x.nome === "Carta di debito 1894" ? 1600 : null;
};

// ---------------------------------------------------------------- elenco degli strumenti della persona
// [{ nome, cartella, tipo, esercente, ultime_cifre, registrato_da_me, limite, resta, nota, soglia_gialla }]
const CHIAVE = (utente) => "spese_strumenti_" + utente;
export function salvaNelTelefono(utente, elenco) {
  try {
    localStorage.setItem(CHIAVE(utente), JSON.stringify({ elenco, ora: new Date().toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }) }));
  } catch (e) { /* memoria non disponibile */ }
}
export function dalTelefono(utente) {
  try { return JSON.parse(localStorage.getItem(CHIAVE(utente)) || "null"); } catch (e) { return null; }
}

// Restituisce { elenco, errore, ora }: «ora» pieno solo se l'elenco viene dal telefono (niente rete).
export async function caricaStrumenti(utente) {
  const att = await supabase.rpc("ci_spese_strumenti_attivi");
  if (att.error) {
    const salvati = dalTelefono(utente);
    if (salvati && erroreDiRete(att.error)) return { elenco: salvati.elenco, errore: "", ora: salvati.ora };
    return { elenco: [], errore: erroreDiRete(att.error) ? "rete" : att.error.message, ora: null };
  }
  const elenco = (att.data || []).map((r) => ({
    nome: r.nome, cartella: r.cartella, tipo: r.tipo || null, esercente: r.esercente || null, ultime_cifre: r.ultime_cifre || null,
    registrato_da_me: !!(r.registrata_da_me ?? r.registrato_da_me), limite: null, resta: null, nota: null,
  }));
  const res = await supabase.rpc("ci_spese_residui");
  if (!res.error && Array.isArray(res.data)) {
    for (const r of res.data) {
      const x = elenco.find((e) => e.nome === r.strumento);
      if (!x) continue;
      Object.assign(x, { limite: r.limite, resta: r.resta, nota: r.nota });
      if ("soglia_gialla" in r) x.soglia_gialla = r.soglia_gialla;
    }
  } else {
    const [sal, sta] = await Promise.all([supabase.rpc("ci_contanti_saldi"), supabase.rpc("ci_strumenti_stato")]);
    const mio = ((sal.data || []).find((r) => r.persona === utente)) || null;
    for (const x of elenco) {
      if (x.nome === "Contanti" && mio) { x.limite = mio.saldo; x.resta = mio.saldo; }
      if (x.nome === "Carta di debito 1894" && sta.data && sta.data.carta_1894) { x.limite = sta.data.carta_1894.limite; x.resta = sta.data.carta_1894.residuo; }
      if (x.nome === "Carta prepagata 8006" && sta.data && sta.data.carta_8006) { x.resta = sta.data.carta_8006.saldo ?? sta.data.carta_8006.residuo ?? null; }
    }
  }
  for (const x of elenco) if (SOLDI_PROPRI.includes(x.nome) && !x.nota) x.nota = "Soldi tuoi: ti saranno rimborsati";
  salvaNelTelefono(utente, elenco);
  return { elenco, errore: "", ora: null };
}

// ---------------------------------------------------------------- registrazione e annullamento
const esito = (e) => (erroreDiRete(e) ? { esito: "rete" } : { esito: "errore", messaggio: (e && e.message) || String(e) });

// carta: { tipo, esercente, cifre }. Restituisce { esito: "ok", strumento } | { esito: "rete" } | { esito: "errore", messaggio }
export async function registraStrumento(carta) {
  let r;
  try { r = await supabase.rpc(FUNZIONI.registra.nome, FUNZIONI.registra.parametri(carta)); } catch (e) { return esito(e); }
  if (r.error) return esito(r.error);
  // restituisce una riga: nome, cartella, tipo, esercente, ultime_cifre, gia_tua
  const d = Array.isArray(r.data) ? r.data[0] : r.data;
  const strumento = (d && typeof d === "object" && d.nome) || (typeof d === "string" ? d : null);
  return { esito: "ok", strumento, giaTua: !!(d && d.gia_tua) };
}

// motivo facoltativo: senza motivo il database scrive «Annullata da chi l'aveva registrata»
export async function annullaStrumento(nome, motivo = null) {
  let r;
  try { r = await supabase.rpc(FUNZIONI.annulla.nome, FUNZIONI.annulla.parametri({ strumento: nome, motivo: (motivo || "").trim() || null })); } catch (e) { return esito(e); }
  if (r.error) return esito(r.error);
  return { esito: "ok" };
}

// spese di quello strumento ancora nel telefono (da inviare)
export async function speseInCodaDi(utente, nome) {
  const coda = await elencoCoda(utente);
  return coda.filter((v) => v.versione === 149 && v.pagatoCon === nome).length;
}

// prelievo con una carta della società: restituisce { id, codice_attesa (vuoto con carta da completare o di credito), strumento }
export async function registraPrelievo(x) {
  return supabase.rpc(FUNZIONI.prelievo.nome, FUNZIONI.prelievo.parametri(x));
}
