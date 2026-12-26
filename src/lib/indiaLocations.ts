export type IndiaLocationMap = Record<string, Record<string, string[]>>;

/**
 * Curated hierarchical dataset covering all 28 Indian States and 8 Union Territories.
 * State / UT -> District -> Cities / Towns.
 */
export const INDIA_LOCATIONS: IndiaLocationMap = {
  'Andhra Pradesh': {
    Visakhapatnam: ['Visakhapatnam', 'Bheemunipatnam', 'Gajuwaka'],
    NTR: ['Vijayawada', 'Ibrahimpatnam', 'Nandigama'],
    Guntur: ['Guntur', 'Tenali', 'Mangalagiri'],
    Tirupati: ['Tirupati', 'Srikalahasti', 'Gudur'],
    Kurnool: ['Kurnool', 'Adoni', 'Yemmiganur'],
  },
  'Arunachal Pradesh': {
    'Papum Pare': ['Itanagar', 'Naharlagun', 'Doimukh'],
    Tawang: ['Tawang', 'Lumla'],
    'West Siang': ['Aalo', 'Basar'],
  },
  Assam: {
    'Kamrup Metropolitan': ['Guwahati', 'Dispur', 'Azara'],
    Dibrugarh: ['Dibrugarh', 'Naharkatiya', 'Chabua'],
    Cachar: ['Silchar', 'Lakhipur', 'Sonai'],
    Jorhat: ['Jorhat', 'Mariani', 'Titabor'],
  },
  Bihar: {
    Patna: ['Patna', 'Danapur', 'Barh', 'Bihta'],
    Gaya: ['Gaya', 'Bodh Gaya', 'Sherghati'],
    Muzaffarpur: ['Muzaffarpur', 'Motipur', 'Kanti'],
    Bhagalpur: ['Bhagalpur', 'Naugachhia', 'Kahalgaon'],
  },
  Chhattisgarh: {
    Raipur: ['Raipur', 'Nava Raipur', 'Arang'],
    Bilaspur: ['Bilaspur', 'Takhatpur', 'Kota'],
    Durg: ['Durg', 'Bhilai', 'Patan'],
    Bastar: ['Jagdalpur', 'Bastar'],
  },
  Goa: {
    'North Goa': ['Panaji', 'Mapusa', 'Calangute', 'Bicholim'],
    'South Goa': ['Margao', 'Vasco da Gama', 'Ponda', 'Curchorem'],
  },
  Gujarat: {
    Ahmedabad: ['Ahmedabad', 'Sanand', 'Dholka'],
    Surat: ['Surat', 'Bardoli', 'Navsari'],
    Vadodara: ['Vadodara', 'Padra', 'Dabhoi'],
    Rajkot: ['Rajkot', 'Gondal', 'Jetpur'],
    Gandhinagar: ['Gandhinagar', 'Kalol', 'Dehgam'],
  },
  Haryana: {
    Gurugram: ['Gurugram', 'Sohna', 'Manesar', 'Pataudi'],
    Faridabad: ['Faridabad', 'Ballabhgarh'],
    Panchkula: ['Panchkula', 'Kalka', 'Pinjore'],
    Hisar: ['Hisar', 'Hansi', 'Barwala'],
    Ambala: ['Ambala', 'Ambala Cantt', 'Naraingarh'],
  },
  'Himachal Pradesh': {
    Shimla: ['Shimla', 'Theog', 'Rampur'],
    Kangra: ['Dharamshala', 'Palampur', 'Kangra'],
    Kullu: ['Kullu', 'Manali', 'Bhuntar'],
    Solan: ['Solan', 'Baddi', 'Parwanoo'],
  },
  Jharkhand: {
    Ranchi: ['Ranchi', 'Bundu', 'Kanke'],
    'Purbi Singhbhum': ['Jamshedpur', 'Ghatshila', 'Chakulia'],
    Dhanbad: ['Dhanbad', 'Jharia', 'Sindri'],
    Bokaro: ['Bokaro Steel City', 'Chas', 'Phusro'],
  },
  Karnataka: {
    'Bengaluru Urban': ['Bengaluru', 'Yelahanka', 'Anekal'],
    Mysuru: ['Mysuru', 'Nanjangud', 'Hunsur'],
    'Dakshina Kannada': ['Mangaluru', 'Puttur', 'Bantwal'],
    Dharwad: ['Hubballi', 'Dharwad', 'Kalghatgi'],
    Belagavi: ['Belagavi', 'Gokak', 'Athani'],
  },
  Kerala: {
    Thiruvananthapuram: ['Thiruvananthapuram', 'Neyyattinkara', 'Attingal'],
    Ernakulam: ['Kochi', 'Aluva', 'Muvattupuzha', 'Kakkanad'],
    Kozhikode: ['Kozhikode', 'Vadakara', 'Koyilandy'],
    Thrissur: ['Thrissur', 'Chalakudy', 'Guruvayur'],
    Wayanad: ['Kalpetta', 'Mananthavady', 'Sulthan Bathery'],
  },
  'Madhya Pradesh': {
    Bhopal: ['Bhopal', 'Berasia', 'Kolar'],
    Indore: ['Indore', 'Mhow', 'Sanwer'],
    Jabalpur: ['Jabalpur', 'Sihora', 'Patan'],
    Gwalior: ['Gwalior', 'Dabra', 'Bhitarwar'],
    Ujjain: ['Ujjain', 'Nagda', 'Barnagar'],
  },
  Maharashtra: {
    Mumbai: ['Mumbai', 'Bandra', 'Andheri', 'Colaba', 'Dadar'],
    'Mumbai Suburban': ['Borivali', 'Kurla', 'Malad', 'Powai', 'Mulund'],
    Pune: ['Pune', 'Pimpri-Chinchwad', 'Baramati', 'Lonavala'],
    Nagpur: ['Nagpur', 'Kamptee', 'Hingna'],
    Thane: ['Thane', 'Kalyan-Dombivli', 'Navi Mumbai', 'Ulhasnagar'],
    Nashik: ['Nashik', 'Malegaon', 'Igatpuri'],
    'Chhatrapati Sambhajinagar': ['Chhatrapati Sambhajinagar', 'Paithan', 'Vaijapur'],
  },
  Manipur: {
    'Imphal West': ['Imphal', 'Lamphelpat', 'Wangoi'],
    'Imphal East': ['Porompat', 'Sawombung'],
    Churachandpur: ['Churachandpur', 'Lamka'],
  },
  Meghalaya: {
    'East Khasi Hills': ['Shillong', 'Cherrapunji', 'Nongstoin'],
    'West Garo Hills': ['Tura', 'Dadenggiri'],
  },
  Mizoram: {
    Aizawl: ['Aizawl', 'Sairang', 'Durtlang'],
    Lunglei: ['Lunglei', 'Hnahthial'],
  },
  Nagaland: {
    Kohima: ['Kohima', 'Jakhama'],
    Dimapur: ['Dimapur', 'Chumoukedima'],
    Mokokchung: ['Mokokchung', 'Tuli'],
  },
  Odisha: {
    Khordha: ['Bhubaneswar', 'Khordha', 'Jatni'],
    Cuttack: ['Cuttack', 'Choudwar', 'Athagarh'],
    Puri: ['Puri', 'Konark', 'Pipili'],
    Sambalpur: ['Sambalpur', 'Burla', 'Hirakud'],
    Ganjam: ['Brahmapur', 'Chhatrapur', 'Gopalpur'],
  },
  Punjab: {
    Ludhiana: ['Ludhiana', 'Khanna', 'Jagraon'],
    Amritsar: ['Amritsar', 'Ajnala', 'Beas'],
    Jalandhar: ['Jalandhar', 'Phagwara', 'Nakodar'],
    'SAS Nagar': ['Mohali', 'Kharar', 'Zirakpur'],
    Patiala: ['Patiala', 'Rajpura', 'Nabha'],
  },
  Rajasthan: {
    Jaipur: ['Jaipur', 'Amber', 'Sanganer', 'Chomu'],
    Jodhpur: ['Jodhpur', 'Bilara', 'Phalodi'],
    Udaipur: ['Udaipur', 'Mavli', 'Nathdwara'],
    Kota: ['Kota', 'Ramganj Mandi', 'Sangod'],
    Ajmer: ['Ajmer', 'Kishangarh', 'Pushkar'],
  },
  Sikkim: {
    Gangtok: ['Gangtok', 'Singtam', 'Rangpo'],
    Namchi: ['Namchi', 'Ravangla', 'Jorethang'],
  },
  'Tamil Nadu': {
    Chennai: ['Chennai', 'Tambaram', 'Avadi', 'Sholinganallur'],
    Coimbatore: ['Coimbatore', 'Pollachi', 'Mettupalayam'],
    Madurai: ['Madurai', 'Melur', 'Usilampatti'],
    Tiruchirappalli: ['Tiruchirappalli', 'Srirangam', 'Manapparai'],
    Salem: ['Salem', 'Mettur', 'Attur'],
  },
  Telangana: {
    Hyderabad: ['Hyderabad', 'Secunderabad', 'Banjara Hills', 'Charminar'],
    Rangareddy: ['Madhapur', 'Gachibowli', 'LB Nagar', 'Shamshabad'],
    Warangal: ['Warangal', 'Hanamkonda', 'Kazipet'],
    Nizamabad: ['Nizamabad', 'Armoor', 'Bodhan'],
  },
  Tripura: {
    'West Tripura': ['Agartala', 'Jirania', 'Mohanpur'],
    Gomati: ['Udaipur', 'Amarpur'],
  },
  'Uttar Pradesh': {
    Lucknow: ['Lucknow', 'Gomti Nagar', 'Alambagh', 'Mohanlalganj'],
    'Gautam Buddha Nagar': ['Noida', 'Greater Noida', 'Dadri'],
    Ghaziabad: ['Ghaziabad', 'Indirapuram', 'Modinagar'],
    Varanasi: ['Varanasi', 'Ramnagar', 'Pindra'],
    Agra: ['Agra', 'Fatehpur Sikri', 'Etmadpur'],
    Kanpur: ['Kanpur', 'Panki', 'Kalyanpur'],
    Prayagraj: ['Prayagraj', 'Naini', 'Phulpur'],
  },
  Uttarakhand: {
    Dehradun: ['Dehradun', 'Rishikesh', 'Mussoorie', 'Vikasnagar'],
    Nainital: ['Nainital', 'Haldwani', 'Ramnagar'],
    Haridwar: ['Haridwar', 'Roorkee', 'Laksar'],
    Chamoli: ['Gopeshwar', 'Joshimath', 'Badrinath'],
  },
  'West Bengal': {
    Kolkata: ['Kolkata', 'Salt Lake', 'Alipore', 'Behala'],
    'North 24 Parganas': ['Barasat', 'Barrackpore', 'Rajarhat', 'Dum Dum'],
    Howrah: ['Howrah', 'Bally', 'Uluberia'],
    Darjeeling: ['Darjeeling', 'Siliguri', 'Kurseong'],
    'Paschim Bardhaman': ['Durgapur', 'Asansol', 'Raniganj'],
  },
  // Union Territories (8)
  'Andaman and Nicobar Islands': {
    'South Andaman': ['Port Blair', 'Ferrargunj'],
    Nicobar: ['Car Nicobar', 'Campbell Bay'],
  },
  Chandigarh: {
    Chandigarh: ['Chandigarh', 'Manimajra', 'Dhanas'],
  },
  'Dadra and Nagar Haveli and Daman and Diu': {
    'Dadra and Nagar Haveli': ['Silvassa', 'Naroli'],
    Daman: ['Daman', 'Moti Daman'],
    Diu: ['Diu'],
  },
  Delhi: {
    'New Delhi': ['New Delhi', 'Connaught Place', 'Chanakyapuri'],
    'Central Delhi': ['Karol Bagh', 'Daryaganj', 'Paharganj'],
    'South Delhi': ['Saket', 'Hauz Khas', 'Mehrauli'],
    'North Delhi': ['Civil Lines', 'Model Town', 'Rohini'],
    'East Delhi': ['Preet Vihar', 'Laxmi Nagar', 'Mayur Vihar'],
  },
  'Jammu and Kashmir': {
    Srinagar: ['Srinagar', 'Hazratbal', 'Pantha Chowk'],
    Jammu: ['Jammu', 'Akhnoor', 'RS Pura'],
    Anantnag: ['Anantnag', 'Pahalgam'],
  },
  Ladakh: {
    Leh: ['Leh', 'Nubra', 'Nyoma'],
    Kargil: ['Kargil', 'Zanskar'],
  },
  Lakshadweep: {
    Lakshadweep: ['Kavaratti', 'Agatti', 'Minicoy'],
  },
  Puducherry: {
    Puducherry: ['Puducherry', 'Oulgaret', 'Villianur'],
    Karaikal: ['Karaikal'],
  },
};

export const INDIAN_STATES = Object.keys(INDIA_LOCATIONS).sort((a, b) => a.localeCompare(b));

export function getDistrictsForState(state: string): string[] {
  const entry = INDIA_LOCATIONS[state];
  return entry ? Object.keys(entry).sort((a, b) => a.localeCompare(b)) : [];
}

export function getCitiesForDistrict(state: string, district: string): string[] {
  const entry = INDIA_LOCATIONS[state]?.[district];
  return entry ? [...entry] : [];
}

export const DEFAULT_LOCATION = {
  state: 'Maharashtra',
  district: 'Mumbai',
  city: 'Mumbai',
};

const STORAGE_KEY = 'resqtrix_selected_location_v1';

export function loadSavedLocation(): { state: string; district: string; city: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<{ state: string; district: string; city: string }>;
    if (
      parsed.state &&
      parsed.district &&
      parsed.city &&
      INDIA_LOCATIONS[parsed.state]?.[parsed.district]?.includes(parsed.city)
    ) {
      return { state: parsed.state, district: parsed.district, city: parsed.city };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
}

export function saveLocation(loc: { state: string; district: string; city: string }): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage errors
  }
}
