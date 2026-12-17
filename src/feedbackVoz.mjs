export function juntarFeedback(anterior,trecho){
  const texto=String(anterior??"");
  const dito=String(trecho??"").trim();
  if(!dito)return texto;
  if(!texto.trim())return dito;
  return texto+( /\s$/.test(texto)?"":" ")+dito;
}
