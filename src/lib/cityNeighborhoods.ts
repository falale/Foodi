export type WestAfricaCityKey = 'dakar' | 'abidjan' | 'conakry';

export interface NeighborhoodPreset {
  name: string;
  sector: string;
  centerLat: number;
  centerLng: number;
  defaultKm: number;
  defaultEta: string;
  defaultFeeFcfa: number;
}

export interface CityDeliveryCatalog {
  key: WestAfricaCityKey;
  label: string;
  country: string;
  flag: string;
  phonePrefix: string;
  neighborhoods: NeighborhoodPreset[];
}

export const WEST_AFRICA_CITIES: CityDeliveryCatalog[] = [
  {
    key: 'dakar',
    label: 'Dakar',
    country: 'Sénégal',
    flag: '🇸🇳',
    phonePrefix: '+221 77 ',
    neighborhoods: [
      { name: 'Almadies', sector: 'Ouest', centerLat: 14.7456, centerLng: -17.5144, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Ngor', sector: 'Ouest', centerLat: 14.7495, centerLng: -17.5150, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Ouakam', sector: 'Ouest', centerLat: 14.7242, centerLng: -17.4888, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Mermoz', sector: 'Centre-Ouest', centerLat: 14.7068, centerLng: -17.4728, defaultKm: 1.8, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Sacré-Cœur', sector: 'Centre', centerLat: 14.7165, centerLng: -17.4658, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Point E', sector: 'Centre', centerLat: 14.6961, centerLng: -17.4608, defaultKm: 1.6, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Fann / Liberté 6', sector: 'Centre', centerLat: 14.7261, centerLng: -17.4647, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Plateau', sector: 'Sud / Affaires', centerLat: 14.6695, centerLng: -17.4380, defaultKm: 1.8, defaultEta: '15–22 min', defaultFeeFcfa: 500 },
      { name: 'Médina', sector: 'Sud', centerLat: 14.6820, centerLng: -17.4470, defaultKm: 1.6, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Yoff', sector: 'Nord', centerLat: 14.7568, centerLng: -17.4841, defaultKm: 2.2, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Parcelles Assainies', sector: 'Nord', centerLat: 14.7632, centerLng: -17.4418, defaultKm: 2.5, defaultEta: '20–25 min', defaultFeeFcfa: 750 },
      { name: 'Pikine / Guédiawaye', sector: 'Banlieue', centerLat: 14.7580, centerLng: -17.3900, defaultKm: 3.0, defaultEta: '22–30 min', defaultFeeFcfa: 1000 }
    ]
  },
  {
    key: 'abidjan',
    label: 'Abidjan',
    country: "Côte d'Ivoire",
    flag: '🇨🇮',
    phonePrefix: '+225 07 ',
    neighborhoods: [
      { name: 'Cocody', sector: 'Nord-Est', centerLat: 5.3484, centerLng: -3.9866, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Deux-Plateaux', sector: 'Cocody', centerLat: 5.3676, centerLng: -3.9974, defaultKm: 2.0, defaultEta: '15–22 min', defaultFeeFcfa: 500 },
      { name: 'Riviera', sector: 'Cocody', centerLat: 5.3590, centerLng: -3.9520, defaultKm: 2.2, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Angré', sector: 'Cocody Nord', centerLat: 5.3948, centerLng: -3.9841, defaultKm: 2.5, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Plateau', sector: 'Centre / Affaires', centerLat: 5.3235, centerLng: -4.0197, defaultKm: 1.8, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Marcory', sector: 'Sud', centerLat: 5.3028, centerLng: -3.9825, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Zone 4', sector: 'Marcory Sud', centerLat: 5.2896, centerLng: -3.9788, defaultKm: 1.8, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Treichville', sector: 'Sud', centerLat: 5.3005, centerLng: -4.0067, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Koumassi', sector: 'Sud-Est', centerLat: 5.2940, centerLng: -3.9532, defaultKm: 2.2, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Yopougon', sector: 'Ouest', centerLat: 5.3453, centerLng: -4.0738, defaultKm: 2.8, defaultEta: '20–30 min', defaultFeeFcfa: 1000 },
      { name: 'Port-Bouët', sector: 'Littoral', centerLat: 5.2572, centerLng: -3.9264, defaultKm: 2.8, defaultEta: '20–28 min', defaultFeeFcfa: 1000 },
      { name: 'Bingerville', sector: 'Est', centerLat: 5.3558, centerLng: -3.8853, defaultKm: 3.0, defaultEta: '22–30 min', defaultFeeFcfa: 1000 }
    ]
  },
  {
    key: 'conakry',
    label: 'Conakry',
    country: 'Guinée',
    flag: '🇬🇳',
    phonePrefix: '+224 62 ',
    neighborhoods: [
      { name: 'Kaloum', sector: 'Centre / Presqu’île', centerLat: 9.5092, centerLng: -13.7122, defaultKm: 1.8, defaultEta: '12–18 min', defaultFeeFcfa: 500 },
      { name: 'Dixinn', sector: 'Centre', centerLat: 9.5467, centerLng: -13.6814, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Minière', sector: 'Dixinn', centerLat: 9.5610, centerLng: -13.6736, defaultKm: 1.8, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Taouyah', sector: 'Ratoma', centerLat: 9.5798, centerLng: -13.6689, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Ratoma', sector: 'Corniche Nord', centerLat: 9.5916, centerLng: -13.6612, defaultKm: 2.0, defaultEta: '15–22 min', defaultFeeFcfa: 500 },
      { name: 'Kipé', sector: 'Ratoma', centerLat: 9.6048, centerLng: -13.6484, defaultKm: 2.0, defaultEta: '15–20 min', defaultFeeFcfa: 500 },
      { name: 'Nongo', sector: 'Ratoma Nord', centerLat: 9.6152, centerLng: -13.6401, defaultKm: 2.2, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Lambanyi', sector: 'Ratoma Nord', centerLat: 9.6226, centerLng: -13.6335, defaultKm: 2.4, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Matam', sector: 'Sud', centerLat: 9.5553, centerLng: -13.6584, defaultKm: 2.0, defaultEta: '15–22 min', defaultFeeFcfa: 500 },
      { name: 'Bambéto', sector: 'Axe Le Prince', centerLat: 9.5904, centerLng: -13.6439, defaultKm: 2.2, defaultEta: '18–25 min', defaultFeeFcfa: 750 },
      { name: 'Cosa', sector: 'Ratoma Est', centerLat: 9.6143, centerLng: -13.6198, defaultKm: 2.5, defaultEta: '20–25 min', defaultFeeFcfa: 750 },
      { name: 'Matoto', sector: 'Est / Aéroport', centerLat: 9.5964, centerLng: -13.6119, defaultKm: 2.8, defaultEta: '20–30 min', defaultFeeFcfa: 1000 }
    ]
  }
];

export function detectCityKey(city?: string | null): WestAfricaCityKey {
  const c = (city || '').trim().toLowerCase();
  if (c.includes('abidjan') || c.includes('cocody') || c.includes('yopougon')) return 'abidjan';
  if (c.includes('conakry') || c.includes('kaloum') || c.includes('ratoma') || c.includes('kipé') || c.includes('kipe')) {
    return 'conakry';
  }
  return 'dakar';
}

export function getCityCatalog(key: WestAfricaCityKey): CityDeliveryCatalog {
  return WEST_AFRICA_CITIES.find((c) => c.key === key) ?? WEST_AFRICA_CITIES[0];
}
