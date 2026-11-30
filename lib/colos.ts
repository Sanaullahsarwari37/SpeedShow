/**
 * Cloudflare data centres (IATA code → city and approximate coordinates), for naming the
 * test server and showing how far away it is. speed.cloudflare.com is anycast: the network
 * routes every visitor to the nearest data centre on its path, and reports it in `cf-meta-colo`.
 */
export const COLOS: Record<string, [city: string, lat: number, lon: number]> = {
  // Europe
  AMS: ["Amsterdam", 52.31, 4.76], ARN: ["Stockholm", 59.65, 17.92], ATH: ["Athens", 37.94, 23.94], BCN: ["Barcelona", 41.3, 2.08],
  BEG: ["Belgrade", 44.82, 20.31], BRU: ["Brussels", 50.9, 4.48], BUD: ["Budapest", 47.44, 19.26], CDG: ["Paris", 49.01, 2.55],
  CPH: ["Copenhagen", 55.62, 12.65], DUB: ["Dublin", 53.42, -6.27], DUS: ["Düsseldorf", 51.29, 6.77], EDI: ["Edinburgh", 55.95, -3.37],
  FRA: ["Frankfurt", 50.04, 8.56], GVA: ["Geneva", 46.24, 6.11], HAM: ["Hamburg", 53.63, 9.99], HEL: ["Helsinki", 60.32, 24.96],
  IST: ["Istanbul", 41.26, 28.74], KBP: ["Kyiv", 50.35, 30.89], KIV: ["Chișinău", 46.93, 28.93], LHR: ["London", 51.47, -0.45],
  LIS: ["Lisbon", 38.77, -9.13], LUX: ["Luxembourg", 49.63, 6.21], MAD: ["Madrid", 40.47, -3.56], MAN: ["Manchester", 53.35, -2.27],
  MRS: ["Marseille", 43.44, 5.22], MUC: ["Munich", 48.35, 11.79], MXP: ["Milan", 45.63, 8.72], OSL: ["Oslo", 60.19, 11.1],
  OTP: ["Bucharest", 44.57, 26.09], PMO: ["Palermo", 38.18, 13.1], PRG: ["Prague", 50.1, 14.26], RIX: ["Riga", 56.92, 23.97],
  FCO: ["Rome", 41.8, 12.25], SOF: ["Sofia", 42.7, 23.41], SKG: ["Thessaloniki", 40.52, 22.97], TLL: ["Tallinn", 59.41, 24.83],
  TBS: ["Tbilisi", 41.67, 44.95], VIE: ["Vienna", 48.11, 16.57], VNO: ["Vilnius", 54.63, 25.29], WAW: ["Warsaw", 52.17, 20.97],
  ZAG: ["Zagreb", 45.74, 16.07], ZRH: ["Zurich", 47.46, 8.55], LED: ["Saint Petersburg", 59.8, 30.26], DME: ["Moscow", 55.41, 37.9],
  EVN: ["Yerevan", 40.15, 44.4], GYD: ["Baku", 40.47, 50.05], CLJ: ["Cluj-Napoca", 46.79, 23.69], LCA: ["Larnaca", 34.88, 33.62],
  // Middle East & Africa
  AMM: ["Amman", 31.72, 35.99], BAH: ["Manama", 26.27, 50.63], BGW: ["Baghdad", 33.26, 44.23], CAI: ["Cairo", 30.12, 31.41],
  DOH: ["Doha", 25.27, 51.61], DXB: ["Dubai", 25.25, 55.36], JED: ["Jeddah", 21.68, 39.16], KWI: ["Kuwait City", 29.24, 47.97],
  MCT: ["Muscat", 23.59, 58.28], RUH: ["Riyadh", 24.96, 46.7], TLV: ["Tel Aviv", 32.01, 34.89], THR: ["Tehran", 35.69, 51.31],
  BEY: ["Beirut", 33.82, 35.49], ACC: ["Accra", 5.61, -0.17], ADD: ["Addis Ababa", 8.98, 38.8], CMN: ["Casablanca", 33.37, -7.59],
  CPT: ["Cape Town", -33.97, 18.6], DAR: ["Dar es Salaam", -6.88, 39.2], DKR: ["Dakar", 14.74, -17.49], JNB: ["Johannesburg", -26.14, 28.24],
  LOS: ["Lagos", 6.58, 3.32], NBO: ["Nairobi", -1.32, 36.93], TUN: ["Tunis", 36.85, 10.23], ALG: ["Algiers", 36.69, 3.22],
  // South & Central Asia
  BLR: ["Bengaluru", 13.2, 77.71], BOM: ["Mumbai", 19.09, 72.87], CCU: ["Kolkata", 22.65, 88.45], DEL: ["New Delhi", 28.56, 77.1],
  HYD: ["Hyderabad", 17.24, 78.43], MAA: ["Chennai", 12.99, 80.17], AMD: ["Ahmedabad", 23.07, 72.63], CMB: ["Colombo", 7.18, 79.88],
  DAC: ["Dhaka", 23.84, 90.4], KTM: ["Kathmandu", 27.7, 85.36], ISB: ["Islamabad", 33.55, 72.83], KHI: ["Karachi", 24.91, 67.16],
  LHE: ["Lahore", 31.52, 74.4], KBL: ["Kabul", 34.57, 69.21], TAS: ["Tashkent", 41.26, 69.28], ALA: ["Almaty", 43.35, 77.04],
  NQZ: ["Astana", 51.02, 71.47], MLE: ["Malé", 4.19, 73.53],
  // East & Southeast Asia, Oceania
  BKK: ["Bangkok", 13.69, 100.75], CGK: ["Jakarta", -6.13, 106.66], HAN: ["Hanoi", 21.22, 105.81], SGN: ["Ho Chi Minh City", 10.82, 106.65],
  HKG: ["Hong Kong", 22.31, 113.92], ICN: ["Seoul", 37.46, 126.44], KIX: ["Osaka", 34.43, 135.24], NRT: ["Tokyo", 35.77, 140.39],
  KUL: ["Kuala Lumpur", 2.75, 101.71], MNL: ["Manila", 14.51, 121.02], SIN: ["Singapore", 1.36, 103.99], TPE: ["Taipei", 25.08, 121.23],
  PNH: ["Phnom Penh", 11.55, 104.84], RGN: ["Yangon", 16.91, 96.13], ULN: ["Ulaanbaatar", 47.84, 106.77], FUK: ["Fukuoka", 33.59, 130.45],
  SYD: ["Sydney", -33.95, 151.18], MEL: ["Melbourne", -37.67, 144.84], BNE: ["Brisbane", -27.38, 153.12], PER: ["Perth", -31.94, 115.97],
  ADL: ["Adelaide", -34.95, 138.53], AKL: ["Auckland", -37.01, 174.79],
  // Americas
  ATL: ["Atlanta", 33.64, -84.43], BOS: ["Boston", 42.36, -71.01], ORD: ["Chicago", 41.98, -87.9], DFW: ["Dallas", 32.9, -97.04],
  DEN: ["Denver", 39.86, -104.67], IAD: ["Ashburn", 38.95, -77.46], IAH: ["Houston", 29.98, -95.34], LAS: ["Las Vegas", 36.08, -115.15],
  LAX: ["Los Angeles", 33.94, -118.41], MIA: ["Miami", 25.79, -80.29], MSP: ["Minneapolis", 44.88, -93.22], EWR: ["Newark", 40.69, -74.17],
  PHX: ["Phoenix", 33.43, -112.01], PDX: ["Portland", 45.59, -122.6], SEA: ["Seattle", 47.45, -122.31], SJC: ["San Jose", 37.36, -121.93],
  SLC: ["Salt Lake City", 40.79, -111.98], DTW: ["Detroit", 42.21, -83.35], CLT: ["Charlotte", 35.21, -80.94], YYZ: ["Toronto", 43.68, -79.63],
  YUL: ["Montréal", 45.47, -73.74], YVR: ["Vancouver", 49.19, -123.18], YYC: ["Calgary", 51.13, -114.01], MEX: ["Mexico City", 19.44, -99.07],
  QRO: ["Querétaro", 20.62, -100.19], GRU: ["São Paulo", -23.43, -46.47], GIG: ["Rio de Janeiro", -22.81, -43.25], EZE: ["Buenos Aires", -34.82, -58.54],
  SCL: ["Santiago", -33.39, -70.79], BOG: ["Bogotá", 4.7, -74.15], LIM: ["Lima", -12.02, -77.11], UIO: ["Quito", -0.13, -78.36],
  PTY: ["Panama City", 9.07, -79.38], SJO: ["San José (CR)", 9.99, -84.2], GUA: ["Guatemala City", 14.58, -90.53], MDE: ["Medellín", 6.16, -75.42],
};

/** "Bucharest (OTP)", or "Cloudflare XYZ" for a data centre not in the table. */
export const coloName = (colo: string) => (COLOS[colo] ? `${COLOS[colo][0]} (${colo})` : `Cloudflare ${colo}`);

/** Great-circle distance (km) from a point to a data centre; null when either is unknown. */
export function coloDistanceKm(colo: string | null | undefined, lat: number | null | undefined, lon: number | null | undefined): number | null {
  const c = colo ? COLOS[colo] : undefined;
  if (!c || lat == null || lon == null) return null;
  const rad = Math.PI / 180;
  const [, la, lo] = c;
  const a = Math.sin(((la - lat) * rad) / 2) ** 2 + Math.cos(lat * rad) * Math.cos(la * rad) * Math.sin(((lo - lon) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** "12 km away", "1,840 km away". */
export const formatDistance = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()} km away`;
