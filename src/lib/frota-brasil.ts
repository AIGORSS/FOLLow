/**
 * Marcas e modelos mais comuns na frota circulante de automóveis e comerciais leves no Brasil,
 * do mais para o menos frequente (ordem aproximada, a partir dos levantamentos de frota e
 * emplacamentos de Sindipeças, Fenabrave e Senatran). Serve para sugerir na hora, sem
 * internet; a tabela FIPE completa entra depois como complemento (versões e anos).
 *
 * `fipe` traz outros nomes que a marca tem na tabela FIPE, para achar o código dela lá.
 */
export type MarcaFrota = { marca: string; fipe?: string[]; modelos: string[] };

export const FROTA_BRASIL: MarcaFrota[] = [
  { marca: "Volkswagen", fipe: ["VW - VolksWagen"], modelos: [
    "Gol", "Fox", "Polo", "Voyage", "Saveiro", "T-Cross", "Up!", "Virtus", "Nivus", "Fusca", "Golf", "Kombi", "Parati",
    "Amarok", "Jetta", "Taos", "SpaceFox", "CrossFox", "Santana", "Tiguan", "Passat", "Polo Sedan", "Bora", "Tera",
  ] },
  { marca: "Chevrolet", fipe: ["GM - Chevrolet"], modelos: [
    "Onix", "Celta", "Corsa", "Prisma", "Classic", "S10", "Tracker", "Cruze", "Spin", "Cobalt", "Montana", "Agile",
    "Astra", "Vectra", "Meriva", "Onix Plus", "Zafira", "Trailblazer", "Equinox", "Kadett", "Monza", "Opala", "Blazer", "Captiva", "Spark",
  ] },
  { marca: "Fiat", modelos: [
    "Uno", "Palio", "Strada", "Siena", "Mobi", "Argo", "Toro", "Grand Siena", "Punto", "Fiorino", "Cronos", "Pulse",
    "Fastback", "Weekend", "Idea", "Doblò", "Ducato", "Linea", "Bravo", "Tempra", "Fiat 147", "Elba", "Prêmio", "Titano",
  ] },
  { marca: "Ford", modelos: [
    "Ka", "Fiesta", "EcoSport", "Ranger", "Focus", "Escort", "Courier", "Ka Sedan", "Fusion", "Territory", "Maverick",
    "Bronco Sport", "Transit", "Edge", "F-250", "F-150", "Del Rey", "Corcel", "Mustang",
  ] },
  { marca: "Renault", modelos: [
    "Sandero", "Logan", "Kwid", "Duster", "Clio", "Captur", "Oroch", "Stepway", "Kardian", "Master", "Megane", "Scénic",
    "Fluence", "Symbol", "Kangoo", "Koleos",
  ] },
  { marca: "Hyundai", modelos: ["HB20", "HB20S", "Creta", "Tucson", "i30", "ix35", "HR", "Santa Fe", "Azera", "Elantra", "Veloster", "Sonata", "Kona"] },
  { marca: "Toyota", modelos: ["Corolla", "Hilux", "Etios", "Yaris", "Corolla Cross", "SW4", "RAV4", "Camry", "Prius", "Bandeirante", "Fielder"] },
  { marca: "Honda", modelos: ["Civic", "Fit", "City", "HR-V", "WR-V", "CR-V", "Accord", "ZR-V"] },
  { marca: "Jeep", modelos: ["Renegade", "Compass", "Commander", "Wrangler", "Grand Cherokee", "Cherokee", "Gladiator"] },
  { marca: "Nissan", modelos: ["Kicks", "Versa", "March", "Frontier", "Sentra", "Livina", "Tiida", "X-Trail", "Leaf"] },
  { marca: "Peugeot", modelos: ["208", "207", "2008", "206", "307", "3008", "308", "408", "Partner", "Expert", "Boxer", "5008", "Hoggar"] },
  { marca: "Citroën", fipe: ["Citroen"], modelos: [
    "C3", "C4 Cactus", "C3 Aircross", "C4", "Xsara Picasso", "C4 Lounge", "C4 Picasso", "Basalt", "Aircross", "Berlingo", "Jumpy", "Jumper", "Xsara",
  ] },
  { marca: "Mitsubishi", modelos: ["L200", "Pajero", "ASX", "Outlander", "Pajero Sport", "Eclipse Cross", "Lancer", "Pajero TR4", "Pajero Dakar"] },
  { marca: "Kia", fipe: ["Kia Motors"], modelos: ["Sportage", "Cerato", "Picanto", "Soul", "Sorento", "Bongo", "Carnival", "Stonic", "Niro", "Rio"] },
  { marca: "Caoa Chery", fipe: ["Caoa Chery/Chery", "Chery"], modelos: [
    "Tiggo 5X", "Tiggo 7", "Tiggo 8", "Tiggo 2", "Arrizo 5", "Arrizo 6", "Tiggo 3X", "QQ", "Celer", "Face",
  ] },
  { marca: "BYD", modelos: ["Dolphin Mini", "Dolphin", "Song Plus", "Song Pro", "Seal", "Yuan Plus", "King", "Shark", "Tan", "Han"] },
  { marca: "Mercedes-Benz", modelos: ["Classe C", "Classe A", "GLA", "Classe E", "GLC", "CLA", "Sprinter", "Classe B", "GLE", "ML", "Vito"] },
  { marca: "BMW", modelos: ["320i", "X1", "118i", "X3", "328i", "X5", "530i", "X6", "X4", "X2", "330e", "i3"] },
  { marca: "Audi", modelos: ["A3", "A4", "Q3", "Q5", "A5", "A1", "Q7", "A6", "TT", "Q8", "e-tron"] },
  { marca: "GWM", fipe: ["GWM", "Great Wall"], modelos: ["Haval H6", "Ora 03", "Haval H6 GT", "Poer", "Tank 300"] },
  { marca: "Land Rover", modelos: ["Range Rover Evoque", "Discovery Sport", "Range Rover Sport", "Defender", "Freelander", "Discovery", "Range Rover Velar", "Range Rover"] },
  { marca: "Volvo", modelos: ["XC60", "XC40", "XC90", "EX30", "S60", "V40", "C40", "S40"] },
  { marca: "Suzuki", modelos: ["Jimny", "Vitara", "Grand Vitara", "S-Cross", "Swift", "SX4"] },
  { marca: "RAM", modelos: ["Rampage", "1500", "2500", "3500", "Classic"] },
  { marca: "Dodge", modelos: ["Journey", "Durango", "Dakota", "Ram", "Charger"] },
  { marca: "JAC", modelos: ["J3", "T40", "T50", "J5", "J6", "T60", "T80", "E-JS1", "iEV40", "T6", "T8"] },
  { marca: "Iveco", modelos: ["Daily"] },
  { marca: "Troller", modelos: ["T4", "Pantanal"] },
  { marca: "Subaru", modelos: ["Forester", "XV", "Impreza", "Outback", "Legacy"] },
  { marca: "Lifan", modelos: ["X60", "320", "530", "X80", "620"] },
  { marca: "Chrysler", modelos: ["PT Cruiser", "300C", "Town & Country", "Grand Caravan"] },
  { marca: "Mini", modelos: ["Cooper", "Countryman", "Clubman"] },
  { marca: "Porsche", modelos: ["Cayenne", "Macan", "911", "Panamera", "Boxster", "Cayman", "Taycan"] },
  { marca: "Effa", modelos: ["M100", "Ulc", "V21", "V22"] },
];

const normal = (v: string) => v.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Marca da lista (pelo nome ou por um dos nomes da FIPE). */
export function marcaFrota(nome: string | null | undefined): MarcaFrota | undefined {
  const n = normal(nome ?? "");
  if (!n) return undefined;
  return FROTA_BRASIL.find((m) => normal(m.marca) === n || (m.fipe ?? []).some((f) => normal(f) === n));
}

/** A versão da FIPE é deste modelo? "Onix" casa com "ONIX HATCH LT 1.0" e não com "Onix Plus" se houver modelo melhor. */
export function versaoDoModelo(versao: string, modelo: string): boolean {
  const v = normal(versao);
  const m = normal(modelo);
  if (!m) return false;
  return v === m || v.startsWith(`${m} `);
}

/** Tira o nome do modelo do começo da versão: ("Onix", "ONIX HATCH LT 1.0") → "HATCH LT 1.0". */
export function versaoSemModelo(versao: string, modelo: string): string {
  const palavrasModelo = normal(modelo).split(" ").filter(Boolean).length;
  if (!versaoDoModelo(versao, modelo)) return versao.trim();
  return versao.trim().split(/\s+/).slice(palavrasModelo).join(" ") || versao.trim();
}

/** Linha de detalhes do veículo: versão (sem repetir o modelo), motorização se a versão não disser, combustível e cor. */
export function detalhesVeiculo(v: { modelo?: string | null; versao?: string | null; motorizacao?: string | null; combustivel?: string | null; cor?: string | null }): string[] {
  const versao = v.versao ? versaoSemModelo(v.versao, v.modelo ?? "") : "";
  const motorNaVersao = Boolean(v.motorizacao && normal(versao).includes(normal(v.motorizacao)));
  return [versao, motorNaVersao ? null : v.motorizacao, v.combustivel, v.cor].filter((x): x is string => Boolean(x));
}

export { normal as normalizarNome };
