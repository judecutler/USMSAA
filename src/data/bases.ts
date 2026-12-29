// Communities with a DoDEA school, open or closed.
// Current list: Wikipedia's DoDEA article (Oct 2026) checked against the per-state and per-country
// counts on dodea.edu. Coordinates are to the community, not the gate: good for a map, not for navigation.
// Line format: id | name | region | place | lat | lon | schools (";" separated)
export type Region = "americas" | "europe" | "pacific";
export type Base = { id: string; name: string; region: Region; place: string; lat: number; lon: number; schools: string[]; closed: boolean };

const OPEN = `
fort-bragg|Fort Bragg|americas|North Carolina|35.14|-79.0|Albritton Middle;Bowley Elementary;Devers Elementary;Gordon Elementary;Hampton Primary;Irwin Intermediate;Poole Elementary;Shughart Elementary;Shughart Middle
camp-lejeune|Camp Lejeune|americas|North Carolina|34.67|-77.35|Bitz Intermediate;Brewster Middle;Heroes Elementary;Johnson Primary;Lejeune High;Tarawa Terrace Elementary
new-river|MCAS New River|americas|North Carolina|34.72|-77.45|DeLalio Elementary
dahlgren|NSF Dahlgren|americas|Virginia|38.33|-77.04|Dahlgren Elementary Middle
quantico|MCB Quantico|americas|Virginia|38.52|-77.29|Crossroads Elementary;Quantico Middle High
west-point|West Point|americas|New York|41.39|-73.96|West Point Elementary;West Point Middle
fort-buchanan|Fort Buchanan|americas|Puerto Rico|18.41|-66.12|Antilles Elementary;Antilles Middle;Antilles High
ramey|Ramey (Aguadilla)|americas|Puerto Rico|18.49|-67.13|Ramey Unit School
guantanamo|Guantanamo Bay|americas|Cuba|19.92|-75.12|W.T. Sampson School
fort-benning|Fort Benning|americas|Georgia|32.36|-84.95|Dexter Elementary;Faith Middle;McBride Elementary;Stowers Elementary;White Elementary
fort-stewart|Fort Stewart|americas|Georgia|31.87|-81.61|Diamond Elementary;Kessler Elementary;Murray Elementary
fort-campbell|Fort Campbell|americas|Kentucky|36.66|-87.47|Barkley Elementary;Barsanti Elementary;Lucas Elementary;Marshall Elementary;Mahaffey Middle;Fort Campbell High
fort-knox|Fort Knox|americas|Kentucky|37.89|-85.96|Kingsolver Elementary;Scott Intermediate;Van Voorhis Elementary;Fort Knox Middle High
fort-jackson|Fort Jackson|americas|South Carolina|34.02|-80.89|C.C. Pinckney Elementary;Pierce Terrace Elementary
beaufort|MCAS Beaufort|americas|South Carolina|32.45|-80.7|Bolden Elementary Middle;Elliott Elementary
fort-rucker|Fort Rucker|americas|Alabama|31.34|-85.71|Ellis D. Parker Elementary
maxwell|Maxwell AFB|americas|Alabama|32.38|-86.35|Maxwell AFB Elementary Middle
ansbach|Ansbach|europe|Germany|49.3|10.64|Ansbach Elementary;Ansbach Middle High
baumholder|Baumholder|europe|Germany|49.62|7.33|Smith Elementary;Baumholder Middle High
garmisch|Garmisch|europe|Germany|47.49|11.1|Garmisch Elementary Middle
grafenwoehr|Grafenwoehr|europe|Germany|49.71|11.92|Grafenwoehr Elementary;Netzaberg Elementary;Netzaberg Middle
vilseck|Vilseck|europe|Germany|49.63|11.8|Vilseck Elementary;Vilseck High
hohenfels|Hohenfels|europe|Germany|49.22|11.84|Hohenfels Elementary;Hohenfels Middle High
kaiserslautern|Kaiserslautern|europe|Germany|49.44|7.72|Kaiserslautern Elementary;Kaiserslautern Middle;Kaiserslautern High;Vogelweh Elementary
landstuhl|Landstuhl|europe|Germany|49.4|7.56|Landstuhl Elementary Middle
sembach|Sembach|europe|Germany|49.51|7.87|Sembach Elementary Middle
ramstein|Ramstein AB|europe|Germany|49.45|7.6|Ramstein Elementary;Ramstein Intermediate;Ramstein Middle;Ramstein High
stuttgart|Stuttgart|europe|Germany|48.69|9.05|Patch Elementary;Patch Middle;Robinson Barracks Elementary;Stuttgart Elementary;Stuttgart High
wiesbaden|Wiesbaden|europe|Germany|50.05|8.3|Aukamm Elementary;Hainerberg Elementary;Wiesbaden Middle;Wiesbaden High
spangdahlem|Spangdahlem AB|europe|Germany|49.97|6.69|Spangdahlem Elementary;Spangdahlem Middle;Spangdahlem High
afnorth|AFNORTH Brunssum|europe|Netherlands|50.94|5.98|AFNORTH Elementary;AFNORTH Middle High
brussels|Brussels|europe|Belgium|50.87|4.47|Brussels Unit School
kleine-brogel|Kleine Brogel|europe|Belgium|51.17|5.47|Kleine Brogel Elementary
shape|SHAPE|europe|Belgium|50.5|3.98|SHAPE Elementary;SHAPE Middle;SHAPE High
alconbury|RAF Alconbury|europe|United Kingdom|52.37|-0.22|Alconbury Elementary;Alconbury Middle High
croughton|RAF Croughton|europe|United Kingdom|51.99|-1.19|Croughton Elementary
lakenheath|RAF Lakenheath|europe|United Kingdom|52.41|0.56|Lakenheath Elementary;Liberty Intermediate;Lakenheath High;Feltwell Elementary
aviano|Aviano AB|europe|Italy|46.03|12.6|Aviano Elementary;Aviano Middle High
livorno|Livorno|europe|Italy|43.6|10.36|Livorno Elementary Middle
naples|Naples|europe|Italy|40.97|14.2|Naples Elementary;Naples Middle High
sigonella|Sigonella|europe|Italy|37.4|14.92|Sigonella Elementary;Sigonella Middle High
vicenza|Vicenza|europe|Italy|45.53|11.58|Vicenza Elementary;Vicenza Middle;Vicenza High
rota|Rota|europe|Spain|36.64|-6.35|Rota Elementary;Rota Middle High
sevilla|Moron (Sevilla)|europe|Spain|37.17|-5.61|Sevilla Elementary Middle
ankara|Ankara|europe|Turkey|39.93|32.86|Ankara Elementary High
bahrain|Bahrain|europe|Bahrain|26.21|50.6|Bahrain Elementary;Bahrain Middle High
camp-zama|Camp Zama|pacific|Japan|35.5|139.4|Arnn Elementary;Zama Middle High
atsugi|NAF Atsugi|pacific|Japan|35.45|139.45|Lanham Elementary
yokosuka|Yokosuka|pacific|Japan|35.29|139.67|Ikego Elementary;Sullivans Elementary;Yokosuka Middle;Nile C. Kinnick High
yokota|Yokota AB|pacific|Japan|35.75|139.35|Mendel Elementary;Yokota West Elementary;Yokota Middle High
misawa|Misawa AB|pacific|Japan|40.7|141.37|Sollars Elementary;Edgren Middle High
iwakuni|MCAS Iwakuni|pacific|Japan|34.14|132.24|Iwakuni Elementary;Iwakuni Middle;M.C. Perry Elementary;M.C. Perry High
sasebo|Sasebo|pacific|Japan|33.16|129.72|Darby Elementary;Sasebo Elementary;E.J. King Middle High
kadena|Kadena AB|pacific|Okinawa, Japan|26.35|127.77|Amelia Earhart Intermediate;Bob Hope Primary;Kadena Elementary;Kadena Middle;Ryukyu Middle;Kadena High
okinawa-camps|Okinawa camps (Foster, Lester, Kinser, McTureous)|pacific|Okinawa, Japan|26.3|127.78|Bechtel Elementary;Killin Elementary;Kinser Elementary;Zukeran Elementary;Lester Middle;Kubasaki High
osan|Osan AB|pacific|South Korea|37.09|127.03|Osan Elementary;Osan Middle High
daegu|Daegu|pacific|South Korea|35.84|128.59|Daegu Elementary;Daegu Middle High
humphreys|Camp Humphreys|pacific|South Korea|36.96|127.03|Humphreys Central Elementary;Humphreys West Elementary;Humphreys Middle;Humphreys High
guam|Guam|pacific|Guam|13.5|144.8|Andersen Elementary;Andersen Middle;McCool Elementary Middle;Guam High
`;
// Closed high schools, so people from places that no longer exist can still find each other. Not complete.
const CLOSED = `
heidelberg|Heidelberg|europe|Germany|49.39|8.69|Heidelberg High
mannheim|Mannheim|europe|Germany|49.51|8.52|Mannheim High
frankfurt|Frankfurt|europe|Germany|50.13|8.67|Frankfurt American High
berlin|Berlin|europe|Germany|52.46|13.28|Berlin American High
munich|Munich|europe|Germany|48.1|11.59|Munich American High
nuernberg|Nürnberg|europe|Germany|49.47|10.99|Nürnberg American High
bremerhaven|Bremen and Bremerhaven|europe|Germany|53.55|8.58|Bremerhaven American High
bonn|Bonn|europe|Germany|50.7|7.14|Bonn American High
bitburg|Bitburg|europe|Germany|49.95|6.56|Bitburg American High
hahn|Hahn|europe|Germany|49.95|7.26|Hahn American High
zweibruecken|Zweibrücken|europe|Germany|49.21|7.4|Zweibrücken American High
wuerzburg|Würzburg|europe|Germany|49.78|9.96|Würzburg American High
bamberg|Bamberg|europe|Germany|49.9|10.91|Bamberg American High
giessen|Giessen|europe|Germany|50.59|8.72|Giessen American High
hanau|Hanau|europe|Germany|50.13|8.95|Hanau American High
fulda|Fulda|europe|Germany|50.55|9.68|Fulda American High
augsburg|Augsburg|europe|Germany|48.37|10.87|Augsburg American High
karlsruhe|Karlsruhe|europe|Germany|49.03|8.39|Karlsruhe American High
london|London|europe|United Kingdom|51.64|-0.77|London Central High
torrejon|Torrejón|europe|Spain|40.48|-3.45|Torrejón American High
incirlik|Incirlik|europe|Turkey|37.0|35.43|Incirlik American High
keflavik|Keflavik|europe|Iceland|63.97|-22.6|A.T. Mahan High
lajes|Lajes|europe|Azores, Portugal|38.76|-27.09|Lajes High
seoul|Seoul (Yongsan)|pacific|South Korea|37.53|126.98|Seoul American High
pusan|Pusan|pacific|South Korea|35.16|129.06|Pusan American School
clark|Clark AB|pacific|Philippines|15.19|120.56|Wagner High
subic|Subic Bay|pacific|Philippines|14.8|120.28|George Dewey High
yokohama|Yokohama|pacific|Japan|35.43|139.65|Yokohama American High (now Kinnick)
panama|Panama Canal Zone|americas|Panama|8.96|-79.56|Balboa High
`;
const parse = (t: string, closed: boolean): Base[] => t.trim().split("\n").map((l) => {
  const [id, name, region, place, lat, lon, s] = l.split("|");
  return { id, name, region: region as Region, place, lat: +lat, lon: +lon, schools: s.split(";"), closed };
});
export const bases: Base[] = [...parse(OPEN, false), ...parse(CLOSED, true)];
export const baseById = (id: string) => bases.find((b) => b.id === id);
export const regionName: Record<Region, string> = { americas: "Americas", europe: "Europe", pacific: "Far East" };
export const allSchools = bases.flatMap((b) => b.schools.map((s) => ({ school: s, base: b.id })));

const DE = "https://en.wikipedia.org/wiki/List_of_DoDDS_high_schools_in_Germany", W = "https://en.wikipedia.org/wiki/";
export type Life = { from: number; to?: number; mascot?: string; colors?: string; src: string };
/** When the high school in each community ran, where a source gives both ends. Missing = not found yet, never a guess. */
export const life: Record<string, Life> = {
  ansbach: { from: 1973, mascot: "Cougars", colors: "Blue and gold", src: DE }, augsburg: { from: 1955, to: 1998, mascot: "Apaches", colors: "Blue and gray", src: DE },
  berlin: { from: 1946, to: 1994, mascot: "Cubs, then Bears", colors: "Maroon and white", src: DE }, bitburg: { from: 1956, to: 2017, mascot: "Barons", colors: "Blue and white", src: DE },
  bonn: { from: 1971, to: 1997, mascot: "Crusaders", colors: "Red and white", src: DE }, bremerhaven: { from: 1946, to: 1993, mascot: "Black Hawks", colors: "Black and gold", src: DE },
  frankfurt: { from: 1946, to: 1995, mascot: "Eagles", colors: "Black and gold", src: W + "Frankfurt_American_High_School" }, fulda: { from: 1983, to: 1994, mascot: "Falcons", colors: "Blue and white", src: DE },
  giessen: { from: 1986, to: 2007, mascot: "Griffins", colors: "Red and black", src: DE }, hahn: { from: 1975, to: 1993, mascot: "Hawks", colors: "Green and yellow", src: DE },
  hanau: { from: 1976, to: 2008, mascot: "Panthers", colors: "Black and gold", src: DE }, heidelberg: { from: 1946, to: 2013, mascot: "Lions", colors: "Blue and gold", src: W + "Heidelberg_High_School" },
  karlsruhe: { from: 1958, to: 1995, mascot: "Knights", colors: "Black and white", src: DE }, mannheim: { from: 1956, to: 2011, mascot: "Bison", colors: "Purple and gold", src: DE },
  munich: { from: 1946, to: 1992, mascot: "Mustangs", colors: "Blue and white", src: W + "Munich_American_High_School" }, nuernberg: { from: 1946, to: 1995, mascot: "Eagles", colors: "Green and white", src: W + "Nurnberg_American_High_School" },
  wuerzburg: { from: 1954, to: 2009, mascot: "Wolves", colors: "Purple and gold", src: DE }, spangdahlem: { from: 2017, src: DE }, stuttgart: { from: 1979, src: DE },
  yokohama: { from: 1946, to: 1971, mascot: "Red Devils", src: W + "Nile_C._Kinnick_High_School" }, yokosuka: { from: 1971, mascot: "Red Devils", src: W + "Nile_C._Kinnick_High_School" },
  sasebo: { from: 1948, mascot: "Cobras", colors: "Red and black", src: W + "Ernest_J._King_Middle_High_School" },
  "okinawa-camps": { from: 1946, mascot: "Dragons", src: W + "Kubasaki_High_School" }, kadena: { from: 1981, src: W + "Kadena_High_School" },
  seoul: { from: 1959, to: 2019, mascot: "Falcons", src: W + "Seoul_American_High_School" }, london: { from: 1952, to: 2007, src: W + "London_Central_High_School" },
};
export const THIS_YEAR = 2026;
export type Status = "open" | "closed" | "unknown" | "before";
export function statusIn(b: Base, year: number): Status {
  if (year >= THIS_YEAR) return b.closed ? "closed" : "open";
  const l = life[b.id]; if (!l) return "unknown";
  return year < l.from ? "before" : l.to && year >= l.to ? "closed" : "open";
}
export const shortName = (b: Base) => b.name.replace(/ \(.*/, "");
/** "Sasebo, Japan". Says a place once when the community and the country share a name. */
export const areaOf = (b: Base) => (b.place.startsWith(shortName(b)) ? b.place : `${shortName(b)}, ${b.place}`);
