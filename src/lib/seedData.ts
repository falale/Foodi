import type {
  CalendarEvent,
  Category,
  Customer,
  DeliveryRider,
  DeliveryZone,
  FoodiDatabase,
  MenuItem,
  Order,
  PlanDefinition,
  Restaurant,
  StarterTemplate,
  Subscription,
  UserAccount
} from '../types/foodi';

export const FOODI_PLANS: PlanDefinition[] = [
  {
    id: 'solo',
    name: 'Solo & Débutant',
    badge: 'Traiteurs & Rue',
    tagline: 'Idéal pour démarrer : gargotes modernes, dibiteries de quartier et traiteurs.',
    monthlyFcfa: 5000,
    yearlyFcfa: 4000,
    orderLimit: 150,
    features: [
      "Jusqu'à 150 commandes / mois",
      'Menu digital QR Code + catégories & photos perso',
      'Caisse rapide POS & rupture de stock en 1 clic',
      'Encaissement Wave, Orange Money & Espèces (0%)',
      'Tickets croissants (Ticket N° 1…) & envoi WhatsApp',
      'Journal de caisse, export CSV & carnet clients Cloud'
    ]
  },
  {
    id: 'performance',
    name: 'Performance',
    badge: '★ Le Plus Choisi',
    tagline: 'Le moteur complet pour maîtriser les coups de feu du midi et ne jamais couper.',
    monthlyFcfa: 10000,
    monthlyOldFcfa: 12000,
    yearlyFcfa: 8000,
    yearlyOldFcfa: 10000,
    orderLimit: null,
    featured: true,
    features: [
      'Commandes WhatsApp, QR Table & Caisse ILLIMITÉES',
      'Encaissements Wave & Orange Money à 0% commission',
      'Écran Cuisine KDS 1-tap, tickets imprimables & suivi client',
      'Brigade livreurs locaux, quartiers GPS & Portail Livreur (PIN)',
      "Calendrier d'activité, réservations & commandes traiteur",
      'Mode hors-ligne PWA 2G (synchronisation auto au retour réseau)',
      'Sauvegarde Cloud sécurisée temps réel & support WhatsApp'
    ]
  },
  {
    id: 'chaine',
    name: 'Chaîne & Multi-sites',
    badge: 'Multi-cuisines',
    tagline: 'Pour les franchises, groupes de restauration et cuisines multi-zones.',
    monthlyFcfa: 13000,
    monthlyOldFcfa: 15000,
    yearlyFcfa: 10400,
    yearlyOldFcfa: 12000,
    orderLimit: null,
    features: [
      'Tout le plan Performance inclus en illimité',
      "Jusqu'à 5 cuisines / points de vente isolés",
      'Radar GPS flotte & routage livreurs multi-zones (Dakar, Abidjan, Conakry)',
      'Gestion multi-équipes (gérant, caissier, cuisine & livreurs)',
      'Exports comptables CSV consolidés & analytique multi-sites',
      'Personnalisation de marque & QR Codes dédiés par site',
      'Accompagnement VIP & gestionnaire de compte dédié 7j/7'
    ]
  }
];

export const DISH_GALLERY = [
  { label: 'Thiéboudienne Royal', url: '/images/app-hero-dish.jpg' },
  { label: 'Alloco Poulet Braisé', url: '/images/app-dish-alloco.jpg' },
  { label: 'Poulet Yassa Citron', url: '/images/app-dish-yassa.jpg' },
  { label: 'Dibiterie Agneau', url: '/images/app-dish-dibiterie.jpg' },
  { label: 'Attiéké Poisson Braisé', url: '/images/app-dish-attieke.jpg' },
  { label: 'Boisson / Table QR', url: '/images/service-qr-table.jpg' },
  { label: 'Cuisine KDS', url: '/images/service-cuisine-kds.jpg' },
  { label: 'Dessert / Caisse', url: '/images/service-caisse-wave.jpg' }
];

export function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `loc_${(h >>> 0).toString(16)}`;
}

export function buildStarterCatalog(
  restaurantId: string,
  template: StarterTemplate
): { categories: Category[]; menuItems: MenuItem[] } {
  const catPlats = `${restaurantId}_cat_plats`;
  const catGrill = `${restaurantId}_cat_grill`;
  const catAlloco = `${restaurantId}_cat_alloco`;
  const catBoissons = `${restaurantId}_cat_boissons`;
  const catDesserts = `${restaurantId}_cat_desserts`;

  const categories: Category[] = [
    { id: catPlats, restaurantId, name: 'Plats du jour', emoji: '🍛', sortOrder: 1 },
    { id: catGrill, restaurantId, name: 'Grillades', emoji: '🍗', sortOrder: 2 },
    { id: catAlloco, restaurantId, name: 'Alloco & Street', emoji: '🍌', sortOrder: 3 },
    { id: catBoissons, restaurantId, name: 'Boissons', emoji: '🥤', sortOrder: 4 },
    { id: catDesserts, restaurantId, name: 'Desserts', emoji: '🍨', sortOrder: 5 }
  ];

  if (template === 'vide') {
    return { categories, menuItems: [] };
  }

  const baseItems: MenuItem[] = [
    {
      id: `${restaurantId}_dish_thieb`,
      restaurantId,
      categoryId: catPlats,
      name: 'Thiéboudienne Royal',
      description: 'Riz cassé parfumé, mérou frais, légumes fondants et sauce tamarin.',
      priceFcfa: 3500,
      imageUrl: '/images/app-hero-dish.jpg',
      options: ['Piment doux', 'Piment fort', 'Sans piment'],
      isAvailable: true,
      isPopular: true,
      rating: '4.9',
      reviewsCount: '1.2k+'
    },
    {
      id: `${restaurantId}_dish_alloco`,
      restaurantId,
      categoryId: catAlloco,
      name: 'Alloco Poulet Braisé',
      description: 'Bananes plantains dorées, poulet braisé au charbon et sauce piment.',
      priceFcfa: 3000,
      imageUrl: '/images/app-dish-alloco.jpg',
      options: ['Piment doux', 'Piment fort', 'Sans piment'],
      isAvailable: true,
      isPopular: true,
      rating: '4.8',
      reviewsCount: '980+'
    },
    {
      id: `${restaurantId}_dish_yassa`,
      restaurantId,
      categoryId: catPlats,
      name: 'Poulet Yassa Citron',
      description: 'Poulet mariné au citron vert, oignons caramélisés et riz blanc.',
      priceFcfa: 3500,
      imageUrl: '/images/app-dish-yassa.jpg',
      options: ['Riz blanc', 'Extra oignons', 'Avec attiéké'],
      isAvailable: true,
      isPopular: true,
      rating: '4.9',
      reviewsCount: '840+'
    },
    {
      id: `${restaurantId}_dish_dibiterie`,
      restaurantId,
      categoryId: catGrill,
      name: 'Dibiterie Agneau Braisé',
      description: 'Épaule d’agneau grillée au feu de bois, moutarde et oignons.',
      priceFcfa: 4500,
      imageUrl: '/images/app-dish-dibiterie.jpg',
      options: ['À point + piment', 'Bien cuit', 'Extra pain'],
      isAvailable: true,
      isPopular: true,
      rating: '4.8',
      reviewsCount: '710+'
    },
    {
      id: `${restaurantId}_dish_attieke`,
      restaurantId,
      categoryId: catGrill,
      name: 'Attiéké Poisson Braisé',
      description: 'Semoule de manioc fraîche, tilapia grillé, avocat et citron vert.',
      priceFcfa: 4000,
      imageUrl: '/images/app-dish-attieke.jpg',
      options: ['Piment frais', 'Sauce tomate', 'Nature'],
      isAvailable: true,
      isPopular: false,
      rating: '4.9',
      reviewsCount: '650+'
    },
    {
      id: `${restaurantId}_dish_bissap`,
      restaurantId,
      categoryId: catBoissons,
      name: 'Jus de Bissap 50cl',
      description: 'Infusion d’hibiscus glacée parfumée à la menthe fraîche.',
      priceFcfa: 500,
      imageUrl: '/images/service-qr-table.jpg',
      options: ['Très frais', 'Peu sucré'],
      isAvailable: true,
      isPopular: false,
      rating: '4.9',
      reviewsCount: '2.1k+'
    },
    {
      id: `${restaurantId}_dish_thiakry`,
      restaurantId,
      categoryId: catDesserts,
      name: 'Thiakry Vanille Maison',
      description: 'Perles de mil onctueuses au yaourt velouté et vanille.',
      priceFcfa: 1200,
      imageUrl: '/images/service-caisse-wave.jpg',
      options: ['Vanille & raisins', 'Nature'],
      isAvailable: true,
      isPopular: false,
      rating: '4.7',
      reviewsCount: '420+'
    }
  ];

  if (template === 'dibiterie') {
    return {
      categories,
      menuItems: [baseItems[3], baseItems[1], baseItems[4], baseItems[5]]
    };
  }
  if (template === 'fastfood') {
    return {
      categories,
      menuItems: [baseItems[1], baseItems[4], baseItems[3], baseItems[5], baseItems[6]]
    };
  }
  return { categories, menuItems: baseItems };
}

export function buildStarterDeliveryNetwork(
  restaurantId: string,
  city = 'Dakar'
): { deliveryZones: DeliveryZone[]; deliveryRiders: DeliveryRider[] } {
  const normalized = city.toLowerCase();

  const cityZones = normalized.includes('abidjan')
    ? [
        { key: 'cocody', name: 'Cocody', km: 1.4, eta: '12–18 min', fee: 500, lat: 5.3484, lng: -3.9886, rider: 'Kouadio Yao', phone: '+225 07 48 12 30 91', vehicle: 'moto' as const, today: 7, total: 142 },
        { key: 'plateau', name: 'Plateau', km: 1.9, eta: '15–22 min', fee: 500, lat: 5.3257, lng: -4.0206, rider: 'Sékou Koné', phone: '+225 05 64 21 88 12', vehicle: 'scooter' as const, today: 5, total: 98 },
        { key: 'marcory', name: 'Marcory', km: 2.3, eta: '18–25 min', fee: 750, lat: 5.3025, lng: -3.9822, rider: 'Bamba Lassina', phone: '+225 07 19 88 45 00', vehicle: 'moto' as const, today: 4, total: 84 },
        { key: 'yopougon', name: 'Yopougon', km: 2.8, eta: '20–28 min', fee: 1000, lat: 5.3396, lng: -4.0731, rider: 'Adama Touré', phone: '+225 01 52 90 11 44', vehicle: 'scooter' as const, today: 6, total: 115 }
      ]
    : normalized.includes('conakry')
      ? [
          { key: 'kaloum', name: 'Kaloum', km: 1.3, eta: '12–18 min', fee: 500, lat: 9.5092, lng: -13.7122, rider: 'Mamadou Bah', phone: '+224 622 45 18 90', vehicle: 'moto' as const, today: 8, total: 164 },
          { key: 'dixinn', name: 'Dixinn', km: 1.8, eta: '15–20 min', fee: 500, lat: 9.5419, lng: -13.6795, rider: 'Ibrahima Sow', phone: '+224 628 19 33 10', vehicle: 'scooter' as const, today: 6, total: 112 },
          { key: 'ratoma', name: 'Ratoma', km: 2.4, eta: '18–25 min', fee: 750, lat: 9.5914, lng: -13.6422, rider: 'Ousmane Camara', phone: '+224 621 77 40 22', vehicle: 'moto' as const, today: 5, total: 96 },
          { key: 'matam', name: 'Matam', km: 2.6, eta: '18–26 min', fee: 750, lat: 9.5562, lng: -13.6552, rider: 'Thierno Diallo', phone: '+224 620 88 14 09', vehicle: 'moto' as const, today: 4, total: 73 }
        ]
      : [
          { key: 'almadies', name: 'Almadies', km: 1.3, eta: '12–18 min', fee: 500, lat: 14.7456, lng: -17.5144, rider: 'Moussa Diallo', phone: '+221 77 512 40 11', vehicle: 'scooter' as const, today: 9, total: 186 },
          { key: 'plateau', name: 'Plateau', km: 1.8, eta: '15–20 min', fee: 500, lat: 14.6708, lng: -17.4381, rider: 'Cheikh Ndiaye', phone: '+221 78 331 09 22', vehicle: 'moto' as const, today: 7, total: 154 },
          { key: 'mermoz', name: 'Mermoz', km: 2.1, eta: '15–22 min', fee: 750, lat: 14.7069, lng: -17.4728, rider: 'Modou Faye', phone: '+221 76 802 15 44', vehicle: 'scooter' as const, today: 6, total: 121 },
          { key: 'parcelles', name: 'Parcelles Assainies', km: 2.7, eta: '18–25 min', fee: 750, lat: 14.7645, lng: -17.4426, rider: 'Pape Diouf', phone: '+221 77 294 61 08', vehicle: 'moto' as const, today: 5, total: 97 }
        ];

  const deliveryZones: DeliveryZone[] = cityZones.map((z) => ({
    id: `${restaurantId}_zone_${z.key}`,
    restaurantId,
    name: z.name,
    maxDistanceKm: z.km,
    etaMinutes: z.eta,
    deliveryFeeFcfa: z.fee,
    centerLat: z.lat,
    centerLng: z.lng,
    isHotZone: true,
    isActive: true
  }));

  const deliveryRiders: DeliveryRider[] = cityZones.map((z, idx) => ({
    id: `${restaurantId}_rider_${z.key}`,
    restaurantId,
    name: z.rider,
    phone: z.phone,
    zoneId: `${restaurantId}_zone_${z.key}`,
    zoneName: z.name,
    vehicle: z.vehicle,
    status: idx === 1 ? 'busy' : 'available',
    deliveriesToday: z.today,
    totalDeliveries: z.total,
    rating: idx % 2 === 0 ? '4.9' : '4.8'
  }));

  return { deliveryZones, deliveryRiders };
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildStarterCalendarEvents(restaurantId: string): CalendarEvent[] {
  const now = new Date();
  const today = toLocalDateKey(now);
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrow = toLocalDateKey(tomorrowDate);
  const in3DaysDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
  const in3Days = toLocalDateKey(in3DaysDate);
  const nowIso = now.toISOString();

  return [
    {
      id: `${restaurantId}_evt_1`,
      restaurantId,
      date: today,
      time: '13:00',
      title: 'Réservation Table VIP (6 pers.)',
      type: 'reservation',
      customerName: 'Famille Ndiaye',
      customerPhone: '+221 77 310 45 88',
      guestsCount: 6,
      notes: 'Thiéboudienne Royal + 2 carafes Bissap frais',
      isDone: false,
      createdAt: nowIso
    },
    {
      id: `${restaurantId}_evt_2`,
      restaurantId,
      date: tomorrow,
      time: '08:30',
      title: 'Approvisionnement marché (mérou & plantains)',
      type: 'supply',
      notes: 'Fournisseur Soumbédioune — vérifier stock piment & oignons',
      isDone: false,
      createdAt: nowIso
    },
    {
      id: `${restaurantId}_evt_3`,
      restaurantId,
      date: in3Days,
      time: '12:30',
      title: 'Commande Traiteur — Bureau Plateau (20 plats)',
      type: 'catering',
      customerName: 'Cabinet Diallo & Associés',
      customerPhone: '+221 76 501 33 19',
      guestsCount: 20,
      notes: '12 Yassa Poulet + 8 Thiéboudienne • Paiement Wave à la livraison',
      isDone: false,
      createdAt: nowIso
    }
  ];
}

export function createInitialDatabase(): FoodiDatabase {
  const now = Date.now();
  const demoRestoId = 'resto_demo_dakar';
  const demoUserId = 'user_demo_aminata';

  const restaurant: Restaurant = {
    id: demoRestoId,
    slug: 'palais-du-thieb',
    name: 'Le Palais du Thiéboudienne',
    locality: 'Almadies',
    city: 'Dakar',
    country: 'Sénégal',
    whatsappPhone: '221776347443',
    waveMerchantPhone: '+221 77 634 74 43',
    omMerchantPhone: '+221 77 634 74 43',
    themeMode: 'foodi',
    isOpen: true,
    createdAt: new Date(now - 2 * 86400_000).toISOString()
  };

  const user: UserAccount = {
    id: demoUserId,
    email: 'demo@foodi.sn',
    fullName: 'Aminata Diallo',
    passwordHash: simpleHash('foodi2026'),
    restaurantId: demoRestoId,
    role: 'owner',
    createdAt: restaurant.createdAt
  };

  const subscription: Subscription = {
    id: 'sub_demo_dakar',
    restaurantId: demoRestoId,
    plan: 'performance',
    billingCycle: 'monthly',
    status: 'trialing',
    trialStartsAt: new Date(now - 2 * 86400_000).toISOString(),
    trialEndsAt: new Date(now + 12 * 86400_000).toISOString(),
    monthlyOrderLimit: null
  };

  const { categories, menuItems } = buildStarterCatalog(demoRestoId, 'africain');
  const { deliveryZones, deliveryRiders } = buildStarterDeliveryNetwork(demoRestoId, 'Dakar');
  const calendarEvents = buildStarterCalendarEvents(demoRestoId);

  const orders: Order[] = [
    {
      id: 'ord_1048',
      restaurantId: demoRestoId,
      orderNumber: '#FD-1048',
      trackingToken: 'tok-fd-1048',
      source: 'whatsapp',
      serviceMode: 'delivery',
      tableOrZone: 'Almadies',
      zoneId: deliveryZones[0].id,
      zoneName: deliveryZones[0].name,
      riderId: deliveryRiders[0].id,
      riderName: deliveryRiders[0].name,
      riderPhone: deliveryRiders[0].phone,
      estimatedMinutes: deliveryZones[0].etaMinutes,
      deliveryFeeFcfa: deliveryZones[0].deliveryFeeFcfa,
      customerName: 'Moussa Diagne',
      customerPhone: '+221 77 412 88 10',
      paymentMethod: 'wave',
      paymentStatus: 'paid',
      status: 'pending',
      totalFcfa: 4500,
      items: [
        {
          id: 'oi_1',
          menuItemId: menuItems[0].id,
          dishName: 'Thiéboudienne Royal',
          unitPriceFcfa: 3500,
          quantity: 1,
          selectedOption: 'Piment doux'
        },
        {
          id: 'oi_2',
          menuItemId: menuItems[5].id,
          dishName: 'Jus de Bissap 50cl',
          unitPriceFcfa: 500,
          quantity: 1,
          selectedOption: 'Très frais'
        }
      ],
      synced: true,
      createdAt: new Date(now - 4 * 60_000).toISOString(),
      updatedAt: new Date(now - 4 * 60_000).toISOString()
    },
    {
      id: 'ord_1047',
      restaurantId: demoRestoId,
      orderNumber: '#FD-1047',
      trackingToken: 'tok-fd-1047',
      source: 'qr_table',
      serviceMode: 'dine_in',
      tableOrZone: 'Table 04',
      customerName: 'Fatou Sarr',
      customerPhone: '+221 78 220 14 09',
      paymentMethod: 'wave',
      paymentStatus: 'paid',
      status: 'preparing',
      totalFcfa: 6000,
      items: [
        {
          id: 'oi_3',
          menuItemId: menuItems[1].id,
          dishName: 'Alloco Poulet Braisé',
          unitPriceFcfa: 3000,
          quantity: 2,
          selectedOption: 'Piment fort'
        }
      ],
      synced: true,
      createdAt: new Date(now - 11 * 60_000).toISOString(),
      updatedAt: new Date(now - 7 * 60_000).toISOString()
    },
    {
      id: 'ord_1046',
      restaurantId: demoRestoId,
      orderNumber: '#FD-1046',
      trackingToken: 'tok-fd-1046',
      source: 'whatsapp',
      serviceMode: 'delivery',
      tableOrZone: 'Plateau',
      zoneId: deliveryZones[1].id,
      zoneName: deliveryZones[1].name,
      riderId: deliveryRiders[1].id,
      riderName: deliveryRiders[1].name,
      riderPhone: deliveryRiders[1].phone,
      estimatedMinutes: deliveryZones[1].etaMinutes,
      deliveryFeeFcfa: deliveryZones[1].deliveryFeeFcfa,
      gpsTracking: {
        origin: { lat: deliveryZones[1].centerLat - 0.008, lng: deliveryZones[1].centerLng - 0.009 },
        destination: { lat: deliveryZones[1].centerLat + 0.006, lng: deliveryZones[1].centerLng + 0.007 },
        riderLocation: { lat: deliveryZones[1].centerLat + 0.0002, lng: deliveryZones[1].centerLng + 0.0005 },
        progressPct: 58,
        distanceRemainingKm: 0.75,
        etaMinutesLeft: 6,
        mode: 'simulated',
        isLive: true,
        updatedAt: new Date(now - 30_000).toISOString()
      },
      customerName: 'Ibrahima Fall',
      customerPhone: '+221 76 501 33 19',
      paymentMethod: 'orange_money',
      paymentStatus: 'paid',
      status: 'on_way',
      totalFcfa: 5500,
      items: [
        {
          id: 'oi_4',
          menuItemId: menuItems[3].id,
          dishName: 'Dibiterie Agneau Braisé',
          unitPriceFcfa: 4500,
          quantity: 1,
          selectedOption: 'À point + piment'
        },
        {
          id: 'oi_5',
          menuItemId: menuItems[5].id,
          dishName: 'Jus de Bissap 50cl',
          unitPriceFcfa: 500,
          quantity: 1,
          selectedOption: 'Très frais'
        }
      ],
      synced: true,
      createdAt: new Date(now - 24 * 60_000).toISOString(),
      updatedAt: new Date(now - 9 * 60_000).toISOString()
    },
    {
      id: 'ord_1045',
      restaurantId: demoRestoId,
      orderNumber: '#FD-1045',
      trackingToken: 'tok-fd-1045',
      source: 'counter',
      serviceMode: 'takeaway',
      tableOrZone: 'Comptoir',
      customerName: 'Aïssatou Koné',
      customerPhone: '+221 77 908 44 21',
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'delivered',
      totalFcfa: 3500,
      items: [
        {
          id: 'oi_6',
          menuItemId: menuItems[2].id,
          dishName: 'Poulet Yassa Citron',
          unitPriceFcfa: 3500,
          quantity: 1,
          selectedOption: 'Riz blanc'
        }
      ],
      synced: true,
      createdAt: new Date(now - 42 * 60_000).toISOString(),
      updatedAt: new Date(now - 18 * 60_000).toISOString()
    }
  ];

  const customers: Customer[] = [
    {
      id: 'cust_1',
      restaurantId: demoRestoId,
      name: 'Moussa Diagne',
      phone: '+221 77 412 88 10',
      neighborhood: 'Almadies',
      ordersCount: 14,
      totalSpentFcfa: 56000,
      preferredPayment: 'wave',
      lastOrderAt: orders[0].createdAt
    },
    {
      id: 'cust_2',
      restaurantId: demoRestoId,
      name: 'Fatou Sarr',
      phone: '+221 78 220 14 09',
      neighborhood: 'Mermoz',
      ordersCount: 9,
      totalSpentFcfa: 41500,
      preferredPayment: 'wave',
      lastOrderAt: orders[1].createdAt
    },
    {
      id: 'cust_3',
      restaurantId: demoRestoId,
      name: 'Ibrahima Fall',
      phone: '+221 76 501 33 19',
      neighborhood: 'Plateau',
      ordersCount: 11,
      totalSpentFcfa: 52000,
      preferredPayment: 'orange_money',
      lastOrderAt: orders[2].createdAt
    },
    {
      id: 'cust_4',
      restaurantId: demoRestoId,
      name: 'Aïssatou Koné',
      phone: '+221 77 908 44 21',
      neighborhood: 'Comptoir',
      ordersCount: 6,
      totalSpentFcfa: 22500,
      preferredPayment: 'cash',
      lastOrderAt: orders[3].createdAt
    }
  ];

  return {
    users: [user],
    restaurants: [restaurant],
    categories,
    menuItems,
    orders,
    customers,
    subscriptions: [subscription],
    deliveryZones,
    deliveryRiders,
    calendarEvents,
    orderSeq: 1048
  };
}
