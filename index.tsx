/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { GoogleGenAI } from '@google/genai';

// --- Data ---
interface Shipment {
    name: string;
    quantity: number;
    eta: string;
}

interface Event {
    title: string;
    description: string;
    type: 'opportunity' | 'risk' | 'mission';
    icon: string;
}

interface Zone {
    description:string;
    gangControl: string;
    heatLevel: number;
    respectReq: number;
    drugPrices: string;
    rumors: string[];
    shipments?: Shipment[];
    event?: Event;
}

interface City {
    description: string;
    zones: { [key: string]: Zone };
}

interface World {
    [key: string]: City;
}

interface CrewMember {
    alias: string;
    role: 'Muscle' | 'Mule' | 'Cook' | 'Fixer' | 'Netrunner' | 'Medic';
    loyalty: number; // 0-100
    upkeep: number; // in clean credits
}

interface Property {
    name: string;
    location: { city: string; zone: string };
    capacity: number; // in CRATES
    maxCapacity: number;
    crewSlots: number;
    upkeep: number; // clean credits
    heatRisk: number; // 0-100
    perk: string;
    crateConfig: ('bags' | 'jars' | 'empty')[];
    type: 'starter' | 'low' | 'mid' | 'high' | 'warehouse';
    cost?: number; // Purchase price in clean credits
    operation: 'none' | 'front' | 'trap_house';
    opDetails?: {
        income: number; // cypher per week
        heat: number;   // heat per week
        risk: number;   // % chance of bad event
        drugSupplyNeeded?: {
            drug: string;
            quantity: number;
        }
    };
    // New strategic fields
    condition: number; // 0-100, pristine condition
    securityLevel: number; // e.g. 1-5
    assignedCrew: string[]; // Aliases of assigned crew members
}

const propertyMarketData: Omit<Property, 'crateConfig' | 'operation' | 'opDetails' | 'condition' | 'securityLevel' | 'assignedCrew'>[] = [
  // Low-End (3)
  { name: 'Hab-Unit 734', location: { city: 'Neon Harbor', zone: 'Cube Stacks' }, type: 'low', cost: 45000, capacity: 5, maxCapacity: 10, crewSlots: 1, upkeep: 150, heatRisk: 8, perk: 'Anonymous, blends in with thousands of others.' },
  { name: 'Rusthaven Bolthole', location: { city: 'Cinderfall', zone: 'Rusthaven' }, type: 'low', cost: 38000, capacity: 6, maxCapacity: 12, crewSlots: 1, upkeep: 120, heatRisk: 12, perk: 'Off the beaten path, low CorpSec presence.' },
  { name: 'Warren Alcove', location: { city: 'Aethelburg Sprawl', zone: 'The Warrens' }, type: 'low', cost: 52000, capacity: 5, maxCapacity: 10, crewSlots: 2, upkeep: 180, heatRisk: 10, perk: 'Direct access to maintenance tunnels for smuggling.' },
  // Mid-End (4)
  { name: 'Metro-Adjacent Apt.', location: { city: 'Neon Harbor', zone: 'Metro' }, type: 'mid', cost: 120000, capacity: 10, maxCapacity: 20, crewSlots: 2, upkeep: 400, heatRisk: 15, perk: 'Excellent transport links for mules.' },
  { name: 'Old Town Loft', location: { city: 'Aethelburg Sprawl', zone: 'Old Town' }, type: 'mid', cost: 150000, capacity: 12, maxCapacity: 25, crewSlots: 3, upkeep: 550, heatRisk: 18, perk: 'Close proximity to black market suppliers.' },
  { name: 'Gion Cyber-Suite', location: { city: 'New Kyoto', zone: 'Gion Cyber-District' }, type: 'mid', cost: 180000, capacity: 8, maxCapacity: 18, crewSlots: 2, upkeep: 700, heatRisk: 25, perk: 'High-tech security suite, difficult to surveil.' },
  { name: 'Stockyards Container Rig', location: { city: 'Gridiron Junction', zone: 'The Stockyards' }, type: 'mid', cost: 110000, capacity: 15, maxCapacity: 30, crewSlots: 2, upkeep: 350, heatRisk: 14, perk: 'Easily disguise illicit goods among legitimate cargo.' },
  // High-End (3)
  { name: 'Downtown Penthouse', location: { city: 'Neon Harbor', zone: 'Downtown' }, type: 'high', cost: 500000, capacity: 20, maxCapacity: 40, crewSlots: 4, upkeep: 2000, heatRisk: 30, perk: 'Impresses high-value clients and recruits.' },
  { name: 'The Grid Skyscraper', location: { city: 'Aethelburg Sprawl', zone: 'The Grid' }, type: 'high', cost: 750000, capacity: 25, maxCapacity: 50, crewSlots: 5, upkeep: 3500, heatRisk: 40, perk: 'Corporate shell address provides excellent cover.' },
  { name: 'Seraphim Station Suite', location: { city: 'Tesseract Valley', zone: 'Seraphim Station' }, type: 'high', cost: 680000, capacity: 22, maxCapacity: 45, crewSlots: 4, upkeep: 3000, heatRisk: 35, perk: 'Private mag-lev access for discreet transport.' },
  // Warehouses (2)
  { name: 'Dockside Warehouse 3', location: { city: 'Neon Harbor', zone: 'The Docks' }, type: 'warehouse', cost: 1200000, capacity: 100, maxCapacity: 200, crewSlots: 8, upkeep: 5000, heatRisk: 50, perk: 'Massive storage for large-scale operations.' },
  { name: 'Forge District Factory', location: { city: 'Cinderfall', zone: 'The Forge' }, type: 'warehouse', cost: 950000, capacity: 120, maxCapacity: 250, crewSlots: 6, upkeep: 4200, heatRisk: 60, perk: 'Industrial noise and traffic mask activities.' },
];


const drugSlang = {
    bags: { singular: 'pack', plural: 'packs' },
    jars: { singular: 'pod', plural: 'pods' }
};

const drugData = {
    "Zynth": { name: "Zynth", type: 'solid', basePrice: 800, description: "Low-grade synthetic cannabis. A quick, dirty high." },
    "Frost": { name: "Frost", type: 'solid', basePrice: 1200, description: "Refined synth-coke. The choice of mid-level corporate drones." },
    "CryoMeth": { name: "CryoMeth", type: 'liquid', basePrice: 1500, description: "Unstable, potent methamphetamine slurry. High risk, high kick." },
    "PurpleFlow": { name: "PurpleFlow", type: 'liquid', basePrice: 1800, description: "A designer codeine-based syrup. Popular in the high-end clubs." },
};


const jobData = {
    "Netrunner": {
        description: "Digital ghosts who navigate the matrix. They bypass firewalls, steal data, and crash systems for the highest bidder. High-risk, high-reward.",
        stats: { "Street Sense": 40, "Trade Craft": 50, "Influence": 30, "Cyberlink": 80, "Force": 20, "Resilience": 30 },
        careerLadder: ["System Infiltrator", "Data Thief", "Netrunner", "Shadow Broker", "Cyber Ghost"]
    },
    "Enforcer": {
        description: "Street-level muscle for corporate or criminal elements. When negotiations fail, they're the ones to call. Intimidation is their primary tool.",
        stats: { "Street Sense": 60, "Trade Craft": 30, "Influence": 40, "Cyberlink": 20, "Force": 80, "Resilience": 70 },
        careerLadder: ["Thug", "Bouncer", "Enforcer", "Syndicate Heavy", "Warlord"]
    },
    "Courier": {
        description: "Specialists in transporting sensitive data or illicit goods through the urban sprawl. They rely on speed, stealth, and nerves of steel.",
        stats: { "Street Sense": 70, "Trade Craft": 40, "Influence": 40, "Cyberlink": 50, "Force": 30, "Resilience": 80 },
        careerLadder: ["Street Runner", "Message Hauler", "Grid Rider", "Syndicate Courier", "Shadow Linker"]
    },
    "Fixer": {
        description: "Information brokers and deal makers. They know everyone, have connections everywhere, and can get their hands on anything... for a price.",
        stats: { "Street Sense": 60, "Trade Craft": 80, "Influence": 80, "Cyberlink": 40, "Force": 20, "Resilience": 40 },
        careerLadder: ["Go-Between", "Info Broker", "Fixer", "Power Broker", "Kingpin"]
    },
    "Doc": {
        description: "Unlicensed street surgeons and cyberware technicians. They operate in back-alley clinics, patching up criminals and installing illegal augmentations.",
        stats: { "Street Sense": 40, "Trade Craft": 60, "Influence": 30, "Cyberlink": 80, "Force": 20, "Resilience": 50 },
        careerLadder: ["Ripperdoc Intern", "Cyber-Scrapper", "Street Doc", "Flesh Sculptor", "Augmentation Guru"]
    }
};

const worldData: World = {
    "Neon Harbor": {
        description: "The original sprawl. A chaotic mix of glittering corporate towers and rain-slicked streets where illegal tech and desperate dreams are traded in equal measure.",
        zones: {
            "Downtown": {
                description: "Corporate hub. Clean, monitored, and deadly for outsiders.",
                gangControl: "Corporate Security",
                heatLevel: 8,
                respectReq: 20,
                drugPrices: "Stable",
                rumors: ["Corp security is testing new facial recognition software.", "A high-level exec is looking for a discreet data leak."]
            },
            "The Hood": {
                description: "Residential blocks controlled by the Big Dawgz. High tension, high opportunity.",
                gangControl: "Big Dawgz",
                heatLevel: 6,
                respectReq: 0,
                drugPrices: "Surging",
                rumors: ["The Dawgz are having internal beef over a new synth shipment.", "Someone's been tagging turf with YN Switch Boys symbols."],
                event: {
                    title: "Gang War",
                    description: "The Big Dawgz and YN Switch Boys are in open conflict. High risk, but abandoned stashes are ripe for the picking.",
                    type: 'risk',
                    icon: '⚠️'
                }
            },
            "Metro": {
                description: "The transport nexus of the city. Always crowded, always watched.",
                gangControl: "Metro Police",
                heatLevel: 5,
                respectReq: 0,
                drugPrices: "Stable",
                rumors: ["Transit cops are running random ID scans.", "A new batch of 'Glimmer' is moving through the commuter lines."]
            },
            "The Docks": {
                description: "Where the real money flows. Goods arrive from off-world, both legal and very illegal.",
                gangControl: "Dock Syndicate",
                heatLevel: 7,
                respectReq: 10,
                drugPrices: "Plummeting",
                rumors: ["A new customs chief is making it hard to move product.", "The YungWunz are trying to muscle in on the port territory."],
                shipments: [
                    { name: "Military-Grade Cyberdeck", quantity: 12, eta: "1 Day" },
                    { name: "Synth-Coke (Grade A)", quantity: 50, eta: "3 Days" },
                    { name: "Illegal Combat Augments", quantity: 5, eta: "6 Days" },
                ]
            },
            "Cube Stacks": {
                 description: "A steel box stacked in rows with a thousand others. The closest thing to 'home'.",
                 gangControl: "Uncontested",
                 heatLevel: 2,
                 respectReq: 0,
                 drugPrices: "Stable",
                 rumors: ["Someone on level 12 is running a pirate net signal.", "Management is threatening another round of 'sanitation' sweeps."]
            }
        }
    },
    "Aethelburg Sprawl": {
        description: "An old-world city buried under layers of new tech. Known for its black market cyberware and ripperdocs who ask no questions.",
        zones: {
            "The Warrens": {
                description: "A labyrinthine network of repurposed maintenance tunnels and forgotten sub-levels. Your 'home' is a small, secured alcove off a main conduit.",
                gangControl: "Uncontested",
                heatLevel: 2,
                respectReq: 0,
                drugPrices: "Stable",
                rumors: ["Someone's siphoning power from the grid mainframe nearby.", "Whispers of a hidden entrance to Old Town circulate."]
            },
            "Old Town": {
                description: "Historic streets, now a maze of illegal clinics and chop shops.",
                gangControl: "YungWunz",
                heatLevel: 4,
                respectReq: 5,
                drugPrices: "Surging",
                rumors: ["A famous ripperdoc is offering untraceable mods.", "Someone is selling faulty cyber-eyes that broadcast user data."],
                event: {
                    title: "Black Market Auction",
                    description: "A rare shipment of pre-collapse tech is being auctioned discreetly. High buy-in, high reward.",
                    type: 'opportunity',
                    icon: '💰'
                }
            },
            "The Grid": {
                description: "The city's financial and tech sector. Tightly controlled.",
                gangControl: "Corporate Security",
                heatLevel: 9,
                respectReq: 30,
                drugPrices: "Stable",
                rumors: ["A corp is offering big bounties for industrial espionage.", "The YN Switch Boys were spotted near the main data hub."]
            },
            "Port Cygnus": {
                description: "A smaller, more discreet port than Neon Harbor's, specializing in high-value, low-volume goods.",
                gangControl: "Dock Syndicate",
                heatLevel: 6,
                respectReq: 15,
                drugPrices: "Stable",
                rumors: ["A shipment of rare chemicals just arrived, perfect for custom synth.", "The port authority is on high alert after a 'pirate' broadcast."],
                shipments: [
                     { name: "Prototype Neural Interface", quantity: 3, eta: "2 Days" },
                     { name: "Refined Zero-G Opioids", quantity: 20, eta: "4 Days" },
                ]
            }
        }
    },
    "Cinderfall": {
        description: "An industrial wasteland where the sky glows orange from the mega-forges. A haven for smugglers and those looking to disappear.",
        zones: {
             "The Forge": {
                description: "The heart of the industrial machine. Dangerous and heavily polluted.",
                gangControl: "YN Switch Boys",
                heatLevel: 7,
                respectReq: 12,
                drugPrices: "Plummeting",
                rumors: ["Workers are using stimulants to meet quotas, creating a desperate market.", "A new foreman is cracking down hard on contraband."]
            },
            "Rusthaven": {
                description: "A sprawling shantytown built from scrap. Lawless and desperate.",
                gangControl: "Uncontested",
                heatLevel: 3,
                respectReq: 0,
                drugPrices: "Surging",
                rumors: ["A new gang is trying to form from disillusioned forge workers.", "You can buy almost any weapon here, if you know who to ask."]
            }
        }
    },
     "Gridiron Junction": {
        description: "A former agricultural hub, now a polluted, dust-choked nexus for overland smugglers. The air tastes of grit and diesel.",
        zones: {
            "The Stockyards": {
                description: "Vast, automated livestock pens, now repurposed as a black market and living space. Your home is a retrofitted shipping container.",
                gangControl: "Uncontested",
                heatLevel: 3,
                respectReq: 0,
                drugPrices: "Stable",
                rumors: ["The overland routes are getting hit by Dust Devil nomads.", "A new rail line is being built, could bring in corporate heat."]
            },
            "Central Station": {
                description: "The main hub for mag-trains and cargo haulers. A place of constant motion and surveillance.",
                gangControl: "Rail Corp Security",
                heatLevel: 6,
                respectReq: 10,
                drugPrices: "Stable",
                rumors: ["CorpSec is cracking down on unregistered cargo.", "The Big Dawgz are trying to get a foothold in freight security."]
            }
        }
    },
    "New Kyoto": {
        description: "A corporate-owned enclave that fetishizes old-world Japanese culture, built on top of the ruins of the old city. Everything is clean, orderly, and watched.",
        zones: {
            "Gion Cyber-District": {
                description: "A maze of holographic geishas, noodle shops, and high-tech pachinko parlors. Entertainment and vice for the corporate elite.",
                gangControl: "YungWunz",
                heatLevel: 7,
                respectReq: 15,
                drugPrices: "Surging",
                rumors: ["The Yakuza are making a play for the district, quietly.", "A new designer drug called 'Zen' is popular with the execs."],
                event: {
                    title: "Urgent Extraction",
                    description: "A ripperdoc needs a client with sensitive data moved out of the zone, no questions asked. Pays well.",
                    type: 'mission',
                    icon: '🎯'
                }
            },
            "Old Town Ruins": {
                description: "The foundations of the old city, a lawless underground. A place to lie low or find forbidden tech. Your hideout is a forgotten subway station.",
                gangControl: "Uncontested",
                heatLevel: 2,
                respectReq: 0,
                drugPrices: "Plummeting",
                rumors: ["Scavengers found a pre-collapse data vault.", "The Switch Boys are using the ruins for their own network relays."]
            }
        }
    }
};


const ethnicities = ["Asian", "Black", "Caucasian", "Hispanic", "Middle Eastern", "Mixed"];
const towns = [
    "Neon Harbor", "Aethelburg Sprawl", "Gridiron Junction", "Cinderfall",
    "Veridia", "Port Cygnus", "The Spire", "New Kyoto", "Onyx District",
    "Steelwater", "Chrome Bay", "Helios Prime", "Argentum", "Tesseract Valley",
    "Rusthaven", "Echo Plaza", "Titan's Reach", "Seraphim Station", "Nova Eden",
    "Azure Core", "The Gutter", "Vektor City", "Terminus", "Hadrian's Wall II"
];

// Ensure all towns have at least placeholder data to prevent crashes
const habZone = {
    description: "Rows of prefabricated hab-units stack towards the sky. A place to lay low, but the walls are thin and everyone has a hustle.",
    gangControl: "Uncontested",
    heatLevel: 2,
    respectReq: 0,
    drugPrices: "Stable",
    rumors: ["Someone on the 3rd floor is running a pirate net signal.", "Management is threatening another round of 'sanitation' sweeps."]
};

const marketZone = {
    description: "A chaotic, semi-legal marketplace where synth-food vendors compete with black market tech stalls. Everything has a price.",
    gangControl: "Local Fixers",
    heatLevel: 4,
    respectReq: 0,
    drugPrices: "Surging",
    rumors: ["A new batch of 'Glimmer' just hit the market.", "The local fixer is paying top chip for off-the-books hardware."]
};

const industrialZone = {
    description: "The rusted heart of the sprawl. Automated factories churn out goods for the corps, while scavengers pick through the toxic runoff.",
    gangControl: "Scav Crews",
    heatLevel: 5,
    respectReq: 5,
    drugPrices: "Plummeting",
    rumors: ["A corp transport was hit nearby; high-grade components are floating around.", "The Scavs are getting territorial."]
};


towns.forEach(town => {
    if (!worldData[town]) {
        worldData[town] = {
            description: `A remote sprawl with limited network access. Official records are heavily redacted. Known as a place for those who want to stay off the grid.`,
            zones: {
                "Hab Sector": { ...habZone },
                "Central Market": { ...marketZone },
                "Industrial Yard": { ...industrialZone }
            }
        };
    }
});


// --- State Management ---
const state = {
  screen: 'start', // 'start' | 'intro' | 'creator' | 'generating' | 'review' | 'storyTwo' | 'overview'
  character: {
    fullName: '',
    streetName: '',
    age: 18,
    sex: 'Male',
    ethnicity: 'Mixed',
    origin: 'Neon Harbor',
    jobField: 'Courier',
    idNumber: '',
    crimes: ["Loitering (Dismissed)", "Unauthorized System Access (Pending)"],
    currentResidence: 'Cube Stacks #42',
    affiliations: [],
  },
  formCharacter: { // Holds data from the form inputs
    fullName: '',
    streetName: '',
    age: 18,
    sex: 'Male',
    ethnicity: 'Mixed',
    origin: 'Neon Harbor',
    jobField: 'Courier',
    idNumber: '',
    crimes: ["Loitering (Dismissed)", "Unauthorized System Access (Pending)"],
    currentResidence: 'Cube Stacks #42',
    affiliations: [],
  },
  portrait: '', // base64 image data url
  game: {
      week: 1,
      stamina: 10,
      maxStamina: 10,
      cleanCredits: 5000,
      cypherChips: 1000,
      heat: 5,
      respect: 2,
      stash: {} as { [key: string]: number },
      crew: [] as CrewMember[],
      maxCrew: 4,
      properties: [] as Property[],
      careerRank: 0, // Index in the job's careerLadder
      weeklyHighlights: ["System Initialized. Welcome to the Outside."],
      newsTicker: [
          "Big Dawgz expand into Suburb Sectors.",
          "Metro heat scans increased after drone outage.",
          "Cypher chip laundering rates dip 5% this week.",
          "Rumors of a new synth-drug hitting the streets in Neon Harbor.",
          "Corporate crackdown on illegal cyberware in Aethelburg Sprawl."
      ],
      empireEvents: [
          "Your fixer secured a line on some off-world synth-pills.",
          "Local Metro cops hassled your mule. Cost you 💠50 to smooth things over.",
          "Big Dawgz tagged your property in The Hood. -2 Respect.",
          "Netrunner successfully siphoned 250 Cypher from a corporate node."
      ],
      currentLocation: { city: 'Neon Harbor', area: 'Cube Stacks' },
      ownedVehicles: [],
      gas: 0,
      stats: {},
      ui: {
          isDashboardOpen: false,
          isActionDrawerOpen: false,
          isIdModalOpen: false,
          isTravelModalOpen: false,
          travelDestination: null as { city: string; area: string } | null,
          activeTab: 'OVERVIEW',
          activeEmpireTab: 'STASH',
          activeEmpirePropertiesTab: 'OWNED',
      }
  }
};

// --- DOM Elements ---
const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

// --- API Initialization ---
let ai;
try {
  ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
} catch (e) {
  console.error(e);
  root.innerHTML = `<div class="error"><h2>API Key Error</h2><p>Could not initialize Google GenAI. Please ensure your API_KEY is set correctly in the environment.</p></div>`;
}


// --- Utility & Game Logic Functions ---
function generateIdNumber() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ01923456789';
  let result = 'UMP-';
  for (let i = 0; i < 12; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
    if ((i + 1) % 4 === 0 && i < 11) result += '-';
  }
  return result;
}

function formatCredits(num) {
    if (num >= 1_000_000_000) {
        return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
    }
    if (num >= 1_000_000) {
        return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (num >= 1000) {
        const thousands = num / 1000;
        if (thousands >= 10 || thousands % 1 === 0) {
            return Math.floor(thousands) + 'K';
        } else {
            return thousands.toFixed(1) + 'K';
        }
    }
    return num.toString();
}

function getStashLimits() {
    let maxBags = 0;
    let maxJars = 0;
    state.game.properties.forEach(prop => {
        prop.crateConfig.forEach(config => {
            if (config === 'bags') maxBags += 40;
            if (config === 'jars') maxJars += 50;
        });
    });
    return { maxBags, maxJars };
}

function getCurrentStashUsage() {
    let currentBags = 0;
    let currentJars = 0;
    for (const drugName in state.game.stash) {
        const drugInfo = drugData[drugName];
        if (drugInfo) {
            const quantity = state.game.stash[drugName] || 0;
            if (drugInfo.type === 'solid') {
                currentBags += quantity;
            } else if (drugInfo.type === 'liquid') {
                currentJars += quantity;
            }
        }
    }
    return { currentBags, currentJars };
}

function calculateBulkCost(quantity, unitPrice) {
    let discountPercent = 0;
    if (quantity >= 50) {
        discountPercent = 15;
    } else if (quantity >= 25) {
        discountPercent = 10;
    } else if (quantity >= 10) {
        discountPercent = 5;
    }

    const totalCost = Math.round(quantity * unitPrice * (1 - discountPercent / 100));
    return { totalCost, discountPercent };
}

function calculateMaxBuy(drug, game, priceModifier) {
    const { cypherChips } = game;
    const { currentBags, currentJars } = getCurrentStashUsage();
    const { maxBags, maxJars } = getStashLimits();

    const unitPrice = Math.round(drug.basePrice * priceModifier);
    if (unitPrice <= 0) return 0;

    const maxStorable = drug.type === 'solid' ? maxBags - currentBags : maxJars - currentJars;
    if (maxStorable <= 0) return 0;

    let affordableQty = 0;
    if (cypherChips >= 50 * unitPrice * 0.85) {
        affordableQty = Math.floor(cypherChips / (unitPrice * 0.85));
    } else if (cypherChips >= 25 * unitPrice * 0.90) {
        affordableQty = Math.floor(cypherChips / (unitPrice * 0.90));
    } else if (cypherChips >= 10 * unitPrice * 0.95) {
        affordableQty = Math.floor(cypherChips / (unitPrice * 0.95));
    } else {
        affordableQty = Math.floor(cypherChips / unitPrice);
    }

    return Math.min(maxStorable, affordableQty);
}

function getConditionColor(condition: number): string {
    if (condition > 60) return 'var(--respect-color)';
    if (condition > 25) return '#fbc531'; // yellow
    return 'var(--loss-color)';
}

function calculateRepairCost(prop: Property): number {
    if (prop.condition >= 100) return 0;
    const baseCost = prop.cost || 20000; // Fallback for starter prop
    const damagePercent = (100 - prop.condition) / 100;
    // Cost is a factor of the property's value and the damage.
    // Let's say 25% of property value to repair from 0 to 100.
    return Math.floor(damagePercent * baseCost * 0.25);
}


// --- API Call ---
async function generatePortrait() {
  if (!ai) return;

  const { age, sex, ethnicity, jobField } = state.character;
  const prompt = `Futuristic, cyberpunk ID card photo of a ${age}-year-old ${ethnicity} ${sex} ${jobField}. Face only, neutral expression, high detail, cinematic lighting.`;

  try {
    const response = await ai.models.generateImages({
      model: 'imagen-4.0-generate-001',
      prompt: prompt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg',
        aspectRatio: '3:4',
      },
    });

    const base64ImageBytes = response.generatedImages[0].image.imageBytes;
    const imageUrl = `data:image/jpeg;base64,${base64ImageBytes}`;
    setState({ portrait: imageUrl, screen: 'review' });

  } catch (error) {
    console.error('Error generating portrait:', error);
    alert('Failed to generate portrait. The model may be unavailable or the request was blocked. Please check the console for details and try again.');
    setState({ screen: 'creator' }); // Revert to creator form on error
  }
}

// --- State Update and Re-render ---
function setState(newState) {
  Object.assign(state, newState);
  render();
}

// --- UI Components / Views ---

function StartScreen() {
    const container = document.createElement('div');
    container.className = 'start-screen';
    container.innerHTML = `
        <h1 class="start-title">OUTSIDE</h1>
        <div class="start-options">
            <button id="start-new-btn" class="btn">Start New Hustle</button>
            <button id="continue-btn" class="btn" disabled>Continue Hustle</button>
        </div>
    `;
    container.querySelector('#start-new-btn')?.addEventListener('click', () => {
        setState({ screen: 'intro' });
    });
    return container;
}


function IntroScreen() {
    const container = document.createElement('div');
    container.className = 'intro-screen';

    const storyContainer = document.createElement('div');
    storyContainer.className = 'story-container';

    const storyTextEl = document.createElement('p');
    storyTextEl.id = 'story-text';
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    storyTextEl.appendChild(cursor);
    
    const skipPrompt = document.createElement('div');
    skipPrompt.className = 'skip-prompt';
    skipPrompt.textContent = 'Tap screen to skip';
    
    storyContainer.appendChild(storyTextEl);
    container.appendChild(storyContainer);
    container.appendChild(skipPrompt);

    const story = "The old heads talk about a time before the chrome... a time when the sky wasn't a bruised purple screen. They say the world was 'real' back then. Food from dirt, not synth-paste... though I hear some black-market joints are slinging 'real' meat. For a price, of course. They had countries, not just corporate sectors. Funny thing is, the hustle's the same. The suits still get their 'vitamins', the desperate still chase the 'ghost'. The slang's different, but the game hasn't changed a bit. This is my story. The year is 2265.";
    let i = 0;
    let typingSpeed = 40;
    let typeWriterTimeout;
    let skipCount = 0;

    const completeTyping = () => {
        clearTimeout(typeWriterTimeout);
        storyTextEl.innerHTML = story; // Remove cursor and set full text
        if (cursor.parentElement) {
            cursor.parentElement.removeChild(cursor);
        }
        skipPrompt.style.display = 'none';
        
        const beginBtn = document.createElement('button');
        beginBtn.id = 'begin-btn';
        beginBtn.className = 'btn btn-primary';
        beginBtn.textContent = 'Initialize ID Creation';
        beginBtn.addEventListener('click', () => {
             const idNumber = generateIdNumber();
             const initialCharacter = {...state.character, idNumber };
             setState({ 
                 screen: 'creator', 
                 character: initialCharacter,
                 formCharacter: { ...initialCharacter } // Initialize form state as a copy
             });
        });
        
        storyContainer.appendChild(beginBtn);
        setTimeout(() => beginBtn.classList.add('visible'), 100);
    }

    const typeWriter = () => {
        if (i < story.length) {
            cursor.before(story.charAt(i));
            i++;
            typeWriterTimeout = setTimeout(typeWriter, typingSpeed);
        } else {
            completeTyping();
        }
    };
    
    container.addEventListener('click', () => {
        skipCount++;
        if (skipCount === 1) {
            typingSpeed = 5; // Speed up
            skipPrompt.textContent = 'Tap again to skip';
        } else if (skipCount === 2) {
            completeTyping();
        }
    });
    
    setTimeout(typeWriter, 500);

    return container;
}

function StoryTwoScreen() {
    const container = document.createElement('div');
    container.className = 'story-two-screen';

    const storyCards = [
        `<p>Year 2265. The world never healed — it just rebuilt itself wrong.</p><p>Governments collapsed, capitals fell, and what’sleft are fractured mega-zones where neon light covers the decay. Drugs outlasted every regime, every system… because people still need escape, and hustlers still need bread.</p>`,
        `<p>You wake up in your rented cube — a steel box stacked in rows with a thousand others. Big enough for a body, a screen, a locker, and space to stash four crates if you’re careful. Each “crate” is your currency, your risk, your lifeline.</p><p>The cubes float above ${state.character.origin}, powered by corporate grids you don’t own, surveilled by drones you can’t trust, surrounded by gangs you might one day outgrow… or die trying.</p>`,
        `<p>You’ve got a choice:</p><p>Stay clean in your job field — steady credits, slow climb, corporate leash.</p><p>Or step Outside — slang, trades, dirty money, and the fast route to a name that echoes.</p>`,
        `<p>Out there are gangs that rule whole zones:<br><b>YungWunz</b> — flash and fury, they own the nightlife.<br><b>Big Dawgz</b> — muscle-bound warlords, heavy in the hood.<br><b>YN Switch Boys</b> — tech-savvy mercs who flip sides when the price is right.</p>`,
        `<p>The territories fight like veins in a dying city — Downtown, Suburb, Metro, Hood, and the Docks. Whoever locks down the docks, locks down the future.</p><p>But it all starts here. One cube. One ID. One hustle.</p>`,
        `<p>You've been saving, scraping by. You've managed to stash away <b>5,000 corporate credits</b> - clean money for rent and synth-paste.</p><p>But you've also got <b>1,000 cypher chips</b> on a ghost drive. Untraceable, dirty. The kind of money that buys opportunity... or a quick grave.</p><p><b>Welcome to the Outside.</b></p>`
    ];
    let currentCardIndex = 0;

    const storyCard = document.createElement('div');
    storyCard.className = 'story-card';

    const title = document.createElement('h2');
    title.className = 'story-title';
    title.textContent = 'INCOMING TRANSMISSION...';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'story-card-content';
    contentDiv.innerHTML = storyCards[currentCardIndex];
    setTimeout(() => contentDiv.classList.add('visible'), 10);

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'story-card-actions';

    const continueBtn = document.createElement('button');
    continueBtn.className = 'btn btn-primary';
    continueBtn.textContent = 'Continue';

    actionsDiv.appendChild(continueBtn);
    storyCard.append(title, contentDiv, actionsDiv);
    container.appendChild(storyCard);

    const updateCard = () => {
        contentDiv.innerHTML = storyCards[currentCardIndex];
        if (currentCardIndex === storyCards.length - 1) {
            continueBtn.textContent = 'Begin Hustle';
        }
        contentDiv.classList.add('visible');
    };

    continueBtn.onclick = () => {
        if (currentCardIndex < storyCards.length - 1) {
            currentCardIndex++;
            contentDiv.classList.remove('visible');
            setTimeout(updateCard, 300); // Wait for fade-out transition
        } else {
            const originCity = state.character.origin;
            const cityZones = worldData[originCity]?.zones || {};
            const startingArea = Object.keys(cityZones).find(zoneName => cityZones[zoneName].respectReq === 0) || Object.keys(cityZones)[0];

            const initialProperty: Property = {
                name: 'Rented Cube',
                location: { city: originCity, zone: startingArea },
                capacity: 4,
                maxCapacity: 8,
                crewSlots: 1,
                upkeep: 50,
                heatRisk: 5,
                perk: 'Basic living quarters. Undetected by routine scans.',
                crateConfig: ['empty', 'empty', 'empty', 'empty'],
                type: 'starter',
                operation: 'none',
                condition: 100,
                securityLevel: 1,
                assignedCrew: [],
            };

            const baseStats = jobData[state.character.jobField].stats;
            const initialMaxStamina = 10;
            const newGameState = {
                ...state.game,
                stats: baseStats,
                week: 1,
                stamina: initialMaxStamina,
                maxStamina: initialMaxStamina,
                cleanCredits: 5000,
                cypherChips: 1000,
                heat: 5,
                respect: 2,
                stash: {},
                crew: [],
                properties: [initialProperty],
                careerRank: 0,
                weeklyHighlights: ["System Initialized. Welcome to the Outside."],
                currentLocation: { city: originCity, area: startingArea },
                ownedVehicles: [],
                gas: 0,
            };
            setState({ screen: 'overview', game: newGameState });
        }
    };

    return container;
}


function IDCardComponent(character, portrait, game, isGenerating, isClickable = true) {
  const { fullName, streetName, age, sex, origin, jobField, idNumber, crimes, currentResidence, affiliations } = character;
  const birthYear = 2265 - age;
  const dob = `07/15/${birthYear}`;
  const currentJobRank = jobData[jobField]?.careerLadder[game.careerRank] || jobField;


  const idCardContainer = document.createElement('div');
  idCardContainer.className = 'id-card-container';
  idCardContainer.innerHTML = `
    <div class="id-card" id="id-card">
      <!-- Front Face -->
      <div class="id-card-face id-card-front">
        <div class="id-header">
            <div class="signature-field">
                 <svg class="thumbprint" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="currentColor">
                    <path d="M12 3a9 9 0 0 0-9 9c0 2.21.81 4.24 2.18 5.84.47.56.81 1.18.98 1.84.15.58.21 1.18.16 1.77-.05.59-.2 1.17-.44 1.7-.12.27-.04.59.2.77.24.18.56.16.77-.07.41-.45.74-.96.98-1.5.2-.44.33-.9.4-1.37.1-.6.04-1.2-.18-1.76-.23-.58-.6-1.08-1.08-1.5-.48-.42-.9-.9-1.24-1.44C4.3 15.6 4 13.86 4 12a8 8 0 0 1 8-8 8 8 0 0 1 8 8c0 1.2-.28 2.33-.78 3.33-.24.48-.4.99-.48 1.51-.08.52-.08 1.04 0 1.56.09.52.26 1.03.5 1.5.13.26.39.42.67.42.1 0 .2-.02.3-.06.3-.12.45-.43.36-.75-.2-.71-.3-1.45-.29-2.19.01-.74.13-1.47.36-2.18.11-.35.26-.69.44-1.02.66-1.19 1-2.51 1-3.93a9 9 0 0 0-9-9z"/>
                 </svg>
                 <div class="signature-value" data-update="signature">${fullName || '...'}</div>
            </div>
            <div class="header-text-group">
                <div class="header-text">
                    <span>IDENTIFICATION</span>
                </div>
                <div class="header-subtext">UNITED MUNICIPALITY OF PROSPERITY</div>
            </div>
        </div>
        <div class="portrait-container" id="portrait-container">
            ${isGenerating 
                ? '<div class="loader"></div>' 
                : portrait 
                    ? `<img src="${portrait}" alt="Character Portrait">`
                    : `<svg class="portrait-placeholder" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 4c1.93 0 3.5 1.57 3.5 3.5S13.93 13 12 13s-3.5-1.57-3.5-3.5S10.07 6 12 6zm0 14c-2.03 0-4.43-.82-6.14-2.88C7.55 15.8 9.68 15 12 15s4.45.8 6.14 2.12C16.43 19.18 14.03 20 12 20z"></path></svg>`
            }
        </div>
        <div class="id-details">
            <div class="id-number-field-wrapper">
                <div class="info-field id-number-field">
                    <div class="id-number-value-group">
                        <div class="info-field-label">ID#</div>
                        <div class="info-field-value" data-update="idNumber">${idNumber}</div>
                    </div>
                     <div class="vitals-icon" id="vitals-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"></path>
                        </svg>
                    </div>
                </div>
            </div>
            <div class="info-field name-field">
                <div class="info-field-label">NAME</div>
                <div class="info-field-value" data-update="fullName">${fullName || '...'}</div>
            </div>
            <div class="info-field job-field">
                <div class="info-field-label">JOB FIELD</div>
                <div class="info-field-value" data-update="jobField">${jobField} - ${currentJobRank}</div>
            </div>
            <div class="info-grid-small">
                 <div class="info-field">
                    <div class="info-field-label">DOB</div>
                    <div class="info-field-value" data-update="dob">${dob}</div>
                </div>
                <div class="info-field">
                    <div class="info-field-label">ORIGIN</div>
                    <div class="info-field-value" data-update="origin">${origin}</div>
                </div>
                <div class="info-field">
                    <div class="info-field-label">SEX</div>
                    <div class="info-field-value" data-update="sex">${sex.charAt(0)}</div>
                </div>
            </div>
        </div>
        <div class="hologram"></div>
        <div class="vitals-overlay">
            <h4>SUBJECT VITALS</h4>
            <div class="vitals-content">
                <div class="vitals-stat">
                    <span>LVL</span>
                    <span>01</span>
                </div>
                <div class="vitals-stat">
                    <span>HP</span>
                    <div class="progress-bar">
                        <div class="progress-bar-fill" style="width: 100%;"></div>
                    </div>
                </div>
                 <div class="vitals-stat">
                    <span>EXP</span>
                    <div class="progress-bar">
                        <div class="progress-bar-fill" style="width: 0%;"></div>
                    </div>
                </div>
            </div>
            <button class="close-vitals">CLOSE</button>
        </div>
      </div>
      <!-- Back Face -->
      <div class="id-card-face id-card-back">
        <div class="magstrip"></div>
        <div class="back-content">
            <div class="street-name-display" data-update="streetName">${streetName || '...'}</div>
            <div class="street-stats">
                <div class="stat-meter">
                    <span class="stat-meter-label">Heat 🔥</span>
                    <div class="meter-bar"><div class="meter-fill heat" style="width: ${game.heat}%"></div></div>
                </div>
                <div class="stat-meter">
                    <span class="stat-meter-label">Respect ⚡</span>
                    <div class="meter-bar"><div class="meter-fill respect" style="width: ${game.respect}%"></div></div>
                </div>
            </div>
            <div class="affiliations">
                 <h4>AFFILIATIONS</h4>
                 <div class="affiliation-tags">
                    ${affiliations.length > 0 ? affiliations.map(tag => `<span class="tag">${tag}</span>`).join('') : '<span class="no-affiliation">-- NONE --</span>'}
                 </div>
            </div>
            <div class="rap-sheet">
              <h4>STREET MARKS</h4>
              <div class="record-list">
                  ${crimes.length === 0 
                      ? '<p class="no-priors">-- CLEAN --</p>' 
                      : crimes.map(crime => `<div>${crime}</div>`).join('')
                  }
              </div>
            </div>
        </div>
      </div>
    </div>
  `;
  const card = idCardContainer.querySelector('#id-card');
  if (card instanceof HTMLElement) {
    if(isClickable) {
        idCardContainer.addEventListener('mousemove', (e) => {
            const { width, height, left, top } = idCardContainer.getBoundingClientRect();
            const x = e.clientX - left;
            const y = e.clientY - top;
            const rotateY = -1 * ((x - width / 2) / (width / 2)) * 10;
            const rotateX = ((y - height / 2) / (height / 2)) * 10;
            
            const isFlipped = card.classList.contains('flipped');
            const flipDegree = isFlipped ? 180 : 0;

            card.style.transform = `perspective(1500px) rotateX(${rotateX}deg) rotateY(${rotateY + flipDegree}deg)`;
        });

        idCardContainer.addEventListener('mouseleave', () => {
            const isFlipped = card.classList.contains('flipped');
            const flipDegree = isFlipped ? 180 : 0;
            card.style.transform = `perspective(1500px) rotateX(0) rotateY(${flipDegree}deg)`;
        });
        
        card.addEventListener('click', (e) => {
            const eventTarget = e.target;
            if (eventTarget instanceof Element && (eventTarget.closest('.close-vitals') || eventTarget.closest('.close-rap-sheet') || eventTarget.closest('.id-modal-trigger'))) {
                return;
            }
            const target = e.currentTarget;
            if (target instanceof HTMLElement) {
                target.classList.toggle('flipped');
                const isFlipped = target.classList.contains('flipped');
                const flipDegree = isFlipped ? 180 : 0;
                target.style.transform = `perspective(1500px) rotateX(0) rotateY(${flipDegree}deg)`;
            }
        });
    }


    // --- Overlay Interactions ---
    const cardFront = card.querySelector('.id-card-front');
    
    // Vitals (Front)
    const vitalsIcon = card.querySelector('#vitals-icon');
    const closeVitalsBtn = card.querySelector('.close-vitals');
    if(cardFront && vitalsIcon && closeVitalsBtn) {
        vitalsIcon.addEventListener('click', (e) => {
            e.stopPropagation();
            cardFront.classList.toggle('show-vitals');
        });
        closeVitalsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            cardFront.classList.remove('show-vitals');
        });
    }

  }
  return idCardContainer;
}

function GeneratingScreen() {
    const container = document.createElement('div');
    container.className = 'generating-screen';

    // Show ID card with committed data and loader
    const idCardEl = IDCardComponent(state.character, '', state.game, true);
    setTimeout(() => idCardEl.classList.add('animate-in'), 10);

    const statusText = document.createElement('p');
    statusText.className = 'status-text';
    statusText.innerHTML = `Scanning biometrics...<br>Generating secure portrait.`;
    
    container.appendChild(idCardEl);
    container.appendChild(statusText);

    // Call the generation function after rendering
    setTimeout(generatePortrait, 500);

    return container;
}

function ReviewScreen() {
    const container = document.createElement('div');
    container.className = 'review-screen';

    const idCardEl = IDCardComponent(state.character, state.portrait, state.game, false);
    setTimeout(() => idCardEl.classList.add('animate-in'), 10);

    const actionPanel = document.createElement('div');
    actionPanel.className = 'action-panel';

    const regenerateBtn = document.createElement('button');
    regenerateBtn.className = 'btn';
    regenerateBtn.textContent = 'Regenerate';
    regenerateBtn.onclick = () => setState({ screen: 'generating' });
    
    const acceptBtn = document.createElement('button');
    acceptBtn.className = 'btn btn-primary';
    acceptBtn.textContent = 'Accept ID';
    acceptBtn.onclick = () => setState({ screen: 'storyTwo' });
    
    actionPanel.append(regenerateBtn, acceptBtn);
    
    container.appendChild(idCardEl);
    container.appendChild(actionPanel);

    return container;
}

function CreatorScreen() {
  const container = document.createElement('div');
  container.className = 'creator-screen';

  // ID Card now uses `formCharacter` to show live updates from the form.
  const idCardEl = IDCardComponent(state.formCharacter, '', state.game, false);
  setTimeout(() => idCardEl.classList.add('animate-in'), 10);

  const controlPanel = document.createElement('div');
  controlPanel.className = 'control-panel';

  const initialJobField = jobData[state.formCharacter.jobField];
  controlPanel.innerHTML = `
    <h2>IDENTITY REGISTRATION</h2>
    <div class="form-group">
        <label for="fullName">Full Name</label>
        <input type="text" id="fullName" class="form-input" value="${state.formCharacter.fullName}">
    </div>
    <div class="form-group">
        <label for="streetName">Street Name</label>
        <input type="text" id="streetName" class="form-input" value="${state.formCharacter.streetName}">
    </div>
     <div class="form-group">
        <label for="jobField">Job Field</label>
        <select id="jobField" class="form-select">
            ${Object.keys(jobData).map(h => `<option value="${h}" ${state.formCharacter.jobField === h ? 'selected' : ''}>${h}</option>`).join('')}
        </select>
    </div>
    <div class="form-group">
        <label for="age">Age</label>
        <input type="number" id="age" class="form-input" min="18" max="65" value="${state.formCharacter.age}">
    </div>
    <div class="form-group">
        <label for="sex">Sex</label>
        <select id="sex" class="form-select">
            <option value="Male" ${state.formCharacter.sex === 'Male' ? 'selected' : ''}>Male</option>
            <option value="Female" ${state.formCharacter.sex === 'Female' ? 'selected' : ''}>Female</option>
        </select>
    </div>
     <div class="form-group">
        <label for="ethnicity">Ethnicity</label>
        <select id="ethnicity" class="form-select">
            ${ethnicities.map(e => `<option value="${e}" ${state.formCharacter.ethnicity === e ? 'selected' : ''}>${e}</option>`).join('')}
        </select>
    </div>
    <div class="form-group">
        <label for="origin">Town of Origin</label>
        <select id="origin" class="form-select">
            ${towns.map(town => `<option value="${town}" ${state.formCharacter.origin === town ? 'selected' : ''}>${town}</option>`).join('')}
        </select>
    </div>
    <div id="job-details-container" class="job-details-container">
        <p class="job-description">${initialJobField.description}</p>
        <div class="stats-grid">
            ${Object.entries(initialJobField.stats).map(([stat, value]) => `
                <div class="stat-item">
                    <span class="stat-name">${stat}</span>
                    <span class="stat-value">${value}</span>
                </div>
            `).join('')}
        </div>
    </div>
    <div id="action-buttons"></div>
  `;
  
  const actionButtonsContainer = controlPanel.querySelector('#action-buttons');
  if (!actionButtonsContainer) throw new Error('Action buttons container not found');

  const actionButton = document.createElement('button');
  actionButton.id = 'proceed-btn';
  actionButton.className = 'btn btn-primary';
  actionButton.textContent = 'Proceed to Biometric Scan';
  actionButton.onclick = () => {
    // Commit form state and move to generating screen
    const committedCharacter = { ...state.formCharacter };
    setState({
        character: committedCharacter,
        screen: 'generating'
    });
  };
  actionButtonsContainer.appendChild(actionButton);
  
  // --- Targeted DOM Update Logic ---
  const jobDetailsContainer = controlPanel.querySelector('#job-details-container');
  
  const updateButtonState = () => {
      const isFormValid = !!(state.formCharacter.fullName && state.formCharacter.streetName);
      actionButton.disabled = !isFormValid;
  };

  const updateDynamicContent = () => {
    if (!jobDetailsContainer) return;

    // Update Job Details panel
    const selectedJobFieldData = jobData[state.formCharacter.jobField];
    jobDetailsContainer.innerHTML = `
      <p class="job-description">${selectedJobFieldData.description}</p>
      <div class="stats-grid">
        ${Object.entries(selectedJobFieldData.stats).map(([stat, value]) => `
          <div class="stat-item">
            <span class="stat-name">${stat}</span>
            <span class="stat-value">${value}</span>
          </div>
        `).join('')}
      </div>
    `;
  };
  
  const handleInputChange = (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;

    const { id, value } = target;
    const updatedValue = id === 'age' ? parseInt(value, 10) || 18 : value;
    
    state.formCharacter[id] = updatedValue;
    
    // Update the ID card in the DOM to reflect form changes
    const card = idCardEl.querySelector('.id-card');
    if (card) {
        const fullNameEl = card.querySelector('[data-update="fullName"]');
        if (fullNameEl instanceof HTMLElement) fullNameEl.innerText = state.formCharacter.fullName || '...';

        const streetNameEl = card.querySelector('[data-update="streetName"]');
        if (streetNameEl instanceof HTMLElement) streetNameEl.innerText = state.formCharacter.streetName || '...';
        
        const jobFieldDisplay = `${state.formCharacter.jobField} - ${jobData[state.formCharacter.jobField].careerLadder[state.game.careerRank]}`;
        const jobFieldEl = card.querySelector('[data-update="jobField"]');
        if (jobFieldEl instanceof HTMLElement) jobFieldEl.innerText = jobFieldDisplay;

        const originEl = card.querySelector('[data-update="origin"]');
        if (originEl instanceof HTMLElement) originEl.innerText = state.formCharacter.origin;

        const sexEl = card.querySelector('[data-update="sex"]');
        if (sexEl instanceof HTMLElement) sexEl.innerText = state.formCharacter.sex.charAt(0);

        const birthYear = 2265 - state.formCharacter.age;
        const dobEl = card.querySelector('[data-update="dob"]');
        if (dobEl instanceof HTMLElement) dobEl.innerText = `07/15/${birthYear}`;

        const signatureEl = card.querySelector('[data-update="signature"]');
        if (signatureEl instanceof HTMLElement) signatureEl.innerText = state.formCharacter.fullName || '...';
    }
    
    updateDynamicContent();
    updateButtonState();
  };
  
  controlPanel.querySelectorAll('.form-input, .form-select').forEach(el => {
      el.addEventListener('input', handleInputChange);
      el.addEventListener('change', handleInputChange);
  });
  
  updateButtonState(); // Set initial button state
  
  container.appendChild(idCardEl);
  container.appendChild(controlPanel);
  return container;
}

function TopHud() {
    const { character, game, portrait } = state;
    const { cleanCredits, cypherChips, heat, respect, ui, week, stamina, maxStamina } = game;
    const streetName = character.streetName || 'Hustler';

    const hud = document.createElement('header');
    hud.className = 'top-hud';
    hud.innerHTML = `
        <div class="hud-left">
            <button class="hud-id-btn" id="hud-id-btn" aria-label="View ID Card">
                <div class="hud-id-card">
                    ${portrait ? `<img src="${portrait}" alt="Portrait">` : `<svg class="portrait-placeholder" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 4c1.93 0 3.5 1.57 3.5 3.5S13.93 13 12 13s-3.5-1.57-3.5-3.5S10.07 6 12 6zm0 14c-2.03 0-4.43-.82-6.14-2.88C7.55 15.8 9.68 15 12 15s4.45.8 6.14 2.12C16.43 19.18 14.03 20 12 20z"></path></svg>`}
                </div>
                <span class="hud-street-name">${streetName}</span>
            </button>
        </div>
        <div class="hud-center hud-stats">
            <div class="stat-display">
                <span class="stat-icon week-icon">Wk</span>
                <span class="stat-value">${week}</span>
            </div>
            <div class="stat-display">
                <span class="stat-icon stamina-icon">🏃</span>
                <span class="stat-value">${stamina}/${maxStamina}</span>
            </div>
            <div class="stat-display">
                <span class="stat-icon heat">🔥</span>
                <span class="stat-value">${heat}</span>
            </div>
             <div class="stat-display">
                <span class="stat-icon respect">⚡</span>
                <span class="stat-value">${respect}</span>
            </div>
            <div class="stat-display currency-display">
                <span class="stat-icon">💠</span>
                <span class="stat-value">${formatCredits(cleanCredits)}</span>
            </div>
            <div class="stat-display currency-display">
                <span class="stat-icon">💎</span>
                <span class="stat-value">${formatCredits(cypherChips)}</span>
            </div>
        </div>
        <div class="hud-right">
            <button class="dashboard-toggle-btn ${ui.isDashboardOpen ? 'open' : ''}" id="dashboard-toggle-btn" aria-label="Toggle Empire Dashboard" aria-expanded="${ui.isDashboardOpen}">
                <div class="hud-chevron">
                    <svg viewBox="0 0 24 24"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"/></svg>
                </div>
            </button>
            <button class="next-week-btn" id="next-week-btn">
                <span class="next-week-text">Next Week</span>
                <span class="next-week-icon">⟳</span>
            </button>
        </div>
    `;
    
    hud.querySelector('#hud-id-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.game.ui.isIdModalOpen = true;
        document.querySelector('.modal-overlay')?.classList.add('open');
    });

    hud.querySelector('#dashboard-toggle-btn')?.addEventListener('click', (e) => {
        state.game.ui.isDashboardOpen = !state.game.ui.isDashboardOpen;
        document.querySelector('.empire-drawer')?.classList.toggle('open', state.game.ui.isDashboardOpen);
        const target = e.currentTarget;
        if (target instanceof HTMLElement) {
            target.classList.toggle('open', state.game.ui.isDashboardOpen);
            target.setAttribute('aria-expanded', String(state.game.ui.isDashboardOpen));
        }
    });

    hud.querySelector('#next-week-btn')?.addEventListener('click', () => {
        const newGameState = JSON.parse(JSON.stringify(state.game)); // Deep copy
        newGameState.week += 1;
        
        // More stamina each level (careerRank)
        const newMaxStamina = 10 + (newGameState.careerRank * 2);
        newGameState.maxStamina = newMaxStamina;
        newGameState.stamina = newMaxStamina; // Replenish stamina
        
        let operationIncome = 0;
        let operationHeat = 0;
        const operationEvents: string[] = [];

        // Process property upkeep and operations
        newGameState.properties.forEach(prop => {
            // Deduct upkeep
            newGameState.cleanCredits -= prop.upkeep;

            // Property Condition Degradation
            let degradation = 0;
            if (prop.operation !== 'none') {
                degradation += Math.ceil(Math.random() * 2); // 1-2 wear from ops
            } else {
                degradation += Math.random() < 0.2 ? 1 : 0; // 20% chance of 1 degradation even if idle
            }

            // Simulate minor negative events causing more damage
            if (prop.operation !== 'none' && Math.random() < 0.05) { // 5% chance of a minor event for active properties
                const extraDamage = 5 + Math.floor(Math.random() * 10);
                degradation += extraDamage;
                operationEvents.push(`🔧 A system malfunction at ${prop.name} caused significant wear.`);
            }
            prop.condition = Math.max(0, prop.condition - degradation);


            // Process 'front' operations
            if (prop.operation === 'front' && prop.opDetails) {
                operationIncome += prop.opDetails.income;
                operationHeat += prop.opDetails.heat;
                
                // Risk check
                if (Math.random() * 100 < prop.opDetails.risk) {
                    const heatSpike = 5 + Math.floor(Math.random() * 10);
                    newGameState.heat += heatSpike;
                    operationEvents.push(`🚨 Increased heat spike (+${heatSpike}) from your operation at ${prop.name}!`);
                }
            }
             // Process 'trap_house' operations
            if (prop.operation === 'trap_house' && prop.opDetails && prop.opDetails.drugSupplyNeeded) {
                const { drug, quantity } = prop.opDetails.drugSupplyNeeded;
                if (newGameState.stash[drug] && newGameState.stash[drug] >= quantity) {
                    // Sufficient supply
                    newGameState.stash[drug] -= quantity;
                    if (newGameState.stash[drug] <= 0) {
                        delete newGameState.stash[drug];
                    }

                    operationIncome += prop.opDetails.income;
                    operationHeat += prop.opDetails.heat;
                    operationEvents.push(`💸 ${prop.name} sold ${quantity} ${drug} for 💎${formatCredits(prop.opDetails.income)}.`);

                    // Risk check
                    if (Math.random() * 100 < prop.opDetails.risk) {
                        const heatSpike = 5 + Math.floor(Math.random() * 15);
                        const fine = Math.floor(Math.random() * 2500) + 500;
                        newGameState.heat += heatSpike;
                        newGameState.cypherChips -= fine;
                        operationEvents.push(`🚨 Shakedown at ${prop.name}! Heat up +${heatSpike}, lost 💎${fine}.`);
                    }

                } else {
                    // Insufficient supply
                    operationEvents.push(`⚠️ The trap house at ${prop.name} ran dry. No sales this week.`);
                }
            }
        });

        newGameState.cypherChips += operationIncome;
        newGameState.heat += operationHeat;

        // Create summary highlights
        newGameState.weeklyHighlights.unshift(`Advanced to Week ${newGameState.week}. Stamina replenished.`);
        if (operationIncome > 0) {
            newGameState.weeklyHighlights.unshift(`Operations generated 💎${formatCredits(operationIncome)}.`);
        }
        if (operationEvents.length > 0) {
            operationEvents.forEach(event => newGameState.weeklyHighlights.unshift(event));
        }

        setState({ game: newGameState });
    });

    return hud;
}

function EmpireDashboard() {
    const { game } = state;
    const { stats, ui } = game;
    const { currentBags, currentJars } = getCurrentStashUsage();
    const { maxBags, maxJars } = getStashLimits();

    const dashboard = document.createElement('div');
    dashboard.className = `empire-drawer ${ui.isDashboardOpen ? 'open' : ''}`;
    dashboard.innerHTML = `
        <div class="drawer-header">
            <div class="drawer-brand">OUTSIDE</div>
            <h2>Command Deck</h2>
        </div>
        <div class="drawer-content">
            <div class="dashboard-widget">
                <h3 class="widget-title">Core Skills</h3>
                <div class="widget-content">
                    ${Object.entries(stats).map(([name, value]) => `
                        <div class="drawer-stat-row">
                            <span class="drawer-stat-name">${name}</span>
                            <div class="progress-bar-container">
                                <div class="progress-bar-fill" style="width: ${value}%"></div>
                            </div>
                            <span class="drawer-stat-value">${value}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
            <div class="dashboard-widget">
                <h3 class="widget-title">Empire Snapshot</h3>
                <div class="widget-content">
                    <div class="snapshot-grid">
                        <div class="snapshot-item"><span>Crew</span><span>${game.crew.length} / ${game.maxCrew} slots</span></div>
                        <div class="snapshot-item"><span>Properties</span><span>${game.properties.length} Owned</span></div>
                        <div class="snapshot-item"><span>Stash</span><span>Bags: ${currentBags}/${maxBags} | Jars: ${currentJars}/${maxJars}</span></div>
                    </div>
                </div>
            </div>
            <div class="dashboard-widget full-width">
                <h3 class="widget-title">Weekly Highlights</h3>
                 <div class="widget-content">
                    <ul class="highlights-list">
                        ${game.weeklyHighlights.map(h => `<li>${h}</li>`).join('')}
                    </ul>
                </div>
            </div>
        </div>
    `;
    return dashboard;
}

function IdModal() {
    const overlay = document.createElement('div');
    overlay.className = `modal-overlay ${state.game.ui.isIdModalOpen ? 'open' : ''}`;
    
    // Pass false for isClickable to prevent the double-modal issue
    const idCardEl = IDCardComponent(state.character, state.portrait, state.game, false);
    
    overlay.appendChild(idCardEl);
    
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            state.game.ui.isIdModalOpen = false;
            overlay.classList.remove('open');
        }
    });

    return overlay;
}

function TravelModal() {
    const { isTravelModalOpen, travelDestination } = state.game.ui;
    const { currentLocation, cleanCredits } = state.game;

    const overlay = document.createElement('div');
    overlay.className = `modal-overlay ${isTravelModalOpen ? 'open' : ''}`;

    if (!isTravelModalOpen || !travelDestination) {
        return overlay;
    }

    const isInterCity = currentLocation.city !== travelDestination.city;

    const travelOptions = isInterCity ? [
        { name: "Mag-Lev Shuttle", cost: 500, description: "High-speed rail connecting major sprawls. Secure, but your ID will be scanned." },
        { name: "Smuggler's Run", cost: 250, description: "Off-the-books transport. Cheaper and anonymous, but comes with its own set of dangers." }
    ] : [
        { name: "On Foot", cost: 0, description: "Slow and risky, but free. Good for keeping a low profile." },
        { name: "Metro-Link", cost: 50, description: "Standard public transit. Fast, efficient, but constant surveillance." }
    ];

    const modal = document.createElement('div');
    modal.className = 'travel-modal';

    modal.innerHTML = `
        <h2>Travel to ${travelDestination.area}</h2>
        <p class="destination-subtext">From: ${currentLocation.area}, ${currentLocation.city}</p>
        <div class="travel-options-list">
            ${travelOptions.map(opt => `
                <button class="travel-option-card" data-method="${opt.name}" data-cost="${opt.cost}" ${cleanCredits < opt.cost ? 'disabled' : ''}>
                    <div class="travel-option-details">
                        <h4>${opt.name}</h4>
                        <p>${opt.description}</p>
                    </div>
                    <div class="travel-option-cost">
                        <span>💠</span>
                        <span>${opt.cost}</span>
                    </div>
                </button>
            `).join('')}
        </div>
        <div class="travel-modal-actions">
            <button class="btn" id="cancel-travel-btn">Cancel</button>
        </div>
    `;

    const handleTravel = (method, cost) => {
        if (cleanCredits >= cost) {
            const newGameState = { ...state.game };
            newGameState.cleanCredits -= cost;
            newGameState.currentLocation = { ...travelDestination };
            newGameState.weeklyHighlights.unshift(`Travelled to ${travelDestination.area} via ${method}.`);
            newGameState.ui = { ...newGameState.ui, isTravelModalOpen: false, travelDestination: null };
            setState({ game: newGameState });
        }
    };
    
    const closeModal = () => {
        const newGameState = { ...state.game };
        newGameState.ui = { ...newGameState.ui, isTravelModalOpen: false, travelDestination: null };
        setState({ game: newGameState });
    };

    modal.querySelectorAll('.travel-option-card').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn as HTMLButtonElement;
            const method = target.dataset.method!;
            const cost = parseInt(target.dataset.cost!, 10);
            handleTravel(method, cost);
        });
    });

    modal.querySelector('#cancel-travel-btn')?.addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            closeModal();
        }
    });

    overlay.appendChild(modal);
    return overlay;
}


function FloatingActionButton() {
    const container = document.createElement('div');
    container.className = 'fab-container';

    const button = document.createElement('button');
    button.className = 'fab';
    button.setAttribute('aria-label', 'Open Navigation');
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a4.5 4.5 0 0 0-4.5 4.5c0 1.76 1.02 3.28 2.47 4.04.1.05.18.12.26.2.2.18.38.4.53.64M16.5 6.5A4.5 4.5 0 0 0 12 2m4.5 4.5c0 1.76-1.02 3.28-2.47 4.04-.1.05-.18.12-.26.2-.2.18-.38.4-.53.64M12 21a9 9 0 0 0 6.6-3.23 M12 21a9 9 0 0 1-6.6-3.23M5.4 17.77A8.97 8.97 0 0 1 3 12c0-2.49 1.01-4.73 2.64-6.36 M18.36 5.64A8.97 8.97 0 0 1 21 12c0 2.49-1.01-4.73-2.64-6.36M12 12.5v-1.5"/></svg>`;

    button.onclick = () => {
        state.game.ui.isActionDrawerOpen = true;
        document.querySelector('.action-drawer-overlay')?.classList.add('open');
    };

    container.appendChild(button);
    return container;
}

function ActionDrawer() {
    const overlay = document.createElement('div');
    overlay.className = `action-drawer-overlay ${state.game.ui.isActionDrawerOpen ? 'open' : ''}`;
    
    const drawer = document.createElement('div');
    drawer.className = 'action-drawer';

    const tabs = ['OVERVIEW', 'MAP', 'EMPIRE', 'STREETS', 'SOCIAL'];
    const { activeTab } = state.game.ui;

    const tabList = document.createElement('div');
    tabList.className = 'action-drawer-tabs';
    tabs.forEach(tabName => {
        const button = document.createElement('button');
        button.className = `action-tab ${activeTab === tabName ? 'active' : ''}`;
        button.dataset.tab = tabName;
        button.textContent = tabName;
        tabList.appendChild(button);
    });

    tabList.addEventListener('click', (e) => {
        const target = e.target;
        if (target instanceof HTMLButtonElement && target.classList.contains('action-tab')) {
            const tabName = target.dataset.tab;
            if (tabName) {
                const tabChanged = state.game.ui.activeTab !== tabName;
                state.game.ui.activeTab = tabName;
                state.game.ui.isActionDrawerOpen = false;
                
                // Manually trigger close animation
                overlay.classList.remove('open');

                // If the tab is different, re-render after animation. Otherwise, just close.
                if (tabChanged) {
                    setTimeout(() => render(), 400); // Duration should match CSS transition
                }
            }
        }
    });

    drawer.appendChild(tabList);
    overlay.appendChild(drawer);

    overlay.addEventListener('click', e => {
        if (e.target === overlay) {
            state.game.ui.isActionDrawerOpen = false;
            overlay.classList.remove('open');
        }
    });
    
    // Animate in based on class, not timeout
    if (state.game.ui.isActionDrawerOpen) {
        setTimeout(() => drawer.classList.add('open'), 10);
    } else {
        drawer.classList.remove('open');
    }

    return overlay;
}


// --- Overview Tab Components ---
function SkillFramework(stats) {
    const widget = document.createElement('div');
    widget.className = 'dashboard-widget';
    widget.innerHTML = `
        <h3 class="widget-title">Skill Framework</h3>
        <div class="widget-content">
            ${Object.entries(stats).map(([name, value]) => `
                <div class="skill-row">
                    <span class="skill-name">${name}</span>
                    <div class="skill-progress-bar">
                        <div class="skill-progress-fill" style="width: ${value}%"></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    return widget;
}

function ResourceFlow(game) {
    const avgLoyalty = game.crew.length > 0 ? Math.round(game.crew.reduce((sum, member) => sum + member.loyalty, 0) / game.crew.length) : 100;
    const { currentBags, currentJars } = getCurrentStashUsage();
    const { maxBags, maxJars } = getStashLimits();

    const widget = document.createElement('div');
    widget.className = 'dashboard-widget';
    widget.innerHTML = `
        <h3 class="widget-title">Resource Flow</h3>
        <div class="widget-content">
            <div class="resource-item">
                <span class="resource-icon">💠</span>
                <span class="resource-label">Clean Credits</span>
                <span class="resource-value">${formatCredits(game.cleanCredits)}</span>
            </div>
            <div class="resource-item">
                <span class="resource-icon">💎</span>
                <span class="resource-label">Cypher Chips</span>
                <span class="resource-value">${formatCredits(game.cypherChips)}</span>
            </div>
            <div class="resource-item">
                <span class="resource-icon">👜</span>
                <span class="resource-label">Bags Stashed</span>
                <span class="resource-value">${currentBags} / ${maxBags}</span>
            </div>
            <div class="resource-item">
                <span class="resource-icon">💧</span>
                <span class="resource-label">Jars Stashed</span>
                <span class="resource-value">${currentJars} / ${maxJars}</span>
            </div>
             <div class="resource-item full-width crew-details">
                <div class="crew-header">
                    <span class="resource-icon">👥</span>
                    <span class="resource-label">Crew</span>
                    <span class="resource-value">${game.crew.length} / ${game.maxCrew} slots</span>
                </div>
                <div class="loyalty-meter">
                    <span class="loyalty-label">Avg. Loyalty</span>
                    <div class="meter-bar">
                        <div class="meter-fill loyalty" style="width: ${avgLoyalty}%"></div>
                    </div>
                </div>
                <div class="crew-roles">
                    ${game.crew.length > 0 ? game.crew.map(member => `<span class="crew-role-tag">${member.role}</span>`).join('') : '<span class="no-crew">-- No Active Crew --</span>'}
                </div>
            </div>
             <div class="resource-item full-width">
                 <div class="crew-header">
                    <span class="resource-icon">🏢</span>
                    <span class="resource-label">Properties</span>
                    <span class="resource-value properties">${game.properties.length} Owned</span>
                 </div>
            </div>
        </div>
    `;
    return widget;
}

function CareerLadder(jobField, currentRank) {
    const widget = document.createElement('div');
    widget.className = 'dashboard-widget';
    widget.innerHTML = `
        <h3 class="widget-title">Career Ladder</h3>
        <div class="widget-content">
            <div class="career-ladder-tree">
                ${jobData[jobField].careerLadder.map((rankName, index) => {
                    let status = 'locked';
                    if (index < currentRank) status = 'completed';
                    if (index === currentRank) status = 'current';
                    return `<div class="ladder-rung ${status}"><span>${rankName}</span></div>`;
                }).join('')}
            </div>
        </div>
    `;
    return widget;
}

function WorldReadouts(character, game) {
     const widget = document.createElement('div');
    widget.className = 'dashboard-widget';
    widget.innerHTML = `
        <h3 class="widget-title">World Readouts</h3>
        <div class="widget-content">
            <div class="location-display">
                <span>Current Location</span>
                <span>${game.currentLocation.city} • ${game.currentLocation.area}</span>
            </div>
            <h4>Weekly Highlights</h4>
            <ul class="highlights-log">
                ${game.weeklyHighlights.map(h => `<li>${h}</li>`).join('')}
            </ul>
        </div>
    `;
    return widget;
}

function NewsTicker(newsItems) {
    const container = document.createElement('div');
    container.className = 'news-ticker-container';
    const track = document.createElement('div');
    track.className = 'news-ticker-track';

    const itemsContent = newsItems.map(item => `<span>${item}</span>`).join('<span class="separator">///</span>');
    track.innerHTML = itemsContent + itemsContent; // Duplicate for seamless loop

    container.appendChild(track);
    return container;
}


function OverviewTabContent(character, game) {
    const container = document.createElement('div');
    container.className = 'overview-dashboard';

    const layout = document.createElement('div');
    layout.className = 'overview-layout';

    // --- Main Column (Left) ---
    const mainCol = document.createElement('div');
    mainCol.className = 'overview-main-col';

    const idContainer = document.createElement('div');
    idContainer.className = 'permanent-id-container';
    const permanentIdCard = IDCardComponent(character, state.portrait, game, false, true);
    permanentIdCard.addEventListener('click', (e) => {
        const eventTarget = e.target;
        if (eventTarget instanceof Element && eventTarget.closest('.id-card')) {
            e.preventDefault();
        }
    });
    idContainer.appendChild(permanentIdCard);

    mainCol.appendChild(idContainer);
    mainCol.appendChild(ResourceFlow(game));
    mainCol.appendChild(CareerLadder(character.jobField, game.careerRank));
    
    // --- Side Column (Right) ---
    const sideCol = document.createElement('div');
    sideCol.className = 'overview-side-col';
    sideCol.appendChild(SkillFramework(game.stats));
    sideCol.appendChild(WorldReadouts(character, game));

    layout.appendChild(mainCol);
    layout.appendChild(sideCol);
    container.appendChild(layout);

    return container;
}

// --- Map Tab Component ---
function MapTabContent() {
    const container = document.createElement('div');
    container.className = 'map-container';

    // Component-level state and helpers
    let selectedCity = state.game.currentLocation.city;
    const intelIntervals = []; // Store interval IDs to clear them on re-render

    // Cleanup function to prevent multiple intervals running for the same element
    const cleanupIntelFeeds = () => {
        intelIntervals.forEach(clearInterval);
        intelIntervals.length = 0; // Clear the array
    };

    // Sets up the cycling text for the intel feeds
    const setupIntelFeeds = () => {
        cleanupIntelFeeds(); // Clear any existing intervals first
        document.querySelectorAll('.zone-intel-feed').forEach(feedEl => {
            if (!(feedEl instanceof HTMLElement)) return;
            const rumors = JSON.parse(feedEl.dataset.rumors || '[]');
            if (rumors.length > 0) {
                let currentIndex = 0;
                const updateRumor = () => {
                    // Simple fade-out/fade-in effect
                    feedEl.style.opacity = '0';
                    setTimeout(() => {
                        feedEl.innerHTML = `<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg> ${rumors[currentIndex]}</span>`;
                        feedEl.style.opacity = '1';
                    }, 250);
                    currentIndex = (currentIndex + 1) % rumors.length;
                };
                updateRumor(); // Initial display
                const intervalId = setInterval(updateRumor, 5000 + Math.random() * 2000); // 5-7 second cycle
                intelIntervals.push(intervalId);
            }
        });
    };

    const renderMap = () => {
        cleanupIntelFeeds();
        container.innerHTML = ''; // Clear previous content

        const layout = document.createElement('div');
        layout.className = 'map-layout';

        // --- Left Panel: World Navigator ---
        const navigator = document.createElement('nav');
        navigator.className = 'map-navigator';
        navigator.innerHTML = `<h3>World Navigator</h3>`;
        const cityList = document.createElement('div');
        cityList.className = 'nav-city-list';

        Object.keys(worldData).forEach(cityName => {
            const button = document.createElement('button');
            button.className = `nav-city-btn ${cityName === selectedCity ? 'active' : ''}`;
            button.textContent = cityName;
            button.onclick = () => {
                selectedCity = cityName;
                renderMap();
            };
            cityList.appendChild(button);
        });
        navigator.appendChild(cityList);
        layout.appendChild(navigator);
        
        // --- Right Panel: Zone Details ---
        const zoneDetails = document.createElement('div');
        zoneDetails.className = 'map-zone-details';
        const cityData = worldData[selectedCity];
        
        zoneDetails.innerHTML = `
            <div class="zone-details-header">
                <h2>${selectedCity}</h2>
                <p>${cityData.description}</p>
            </div>
        `;
        const zonesGrid = document.createElement('div');
        zonesGrid.className = 'map-zones-grid';

        Object.entries(cityData.zones).forEach(([zoneName, zoneData]) => {
            const isCurrent = state.game.currentLocation.city === selectedCity && state.game.currentLocation.area === zoneName;
            const canAccess = state.game.respect >= zoneData.respectReq;

            let cardClass = 'map-zone-card';
            if (isCurrent) cardClass += ' current';
            if (!canAccess) cardClass += ' locked';

            const zoneCard = document.createElement('div');
            zoneCard.className = cardClass;

            const shipmentHtml = zoneData.shipments ? `<div class="shipment-indicator">INBOUND CARGO</div>` : '';
            
            const eventHtml = zoneData.event
                ? `<div class="zone-event-indicator event-${zoneData.event.type}">
                    <span class="event-icon">${zoneData.event.icon}</span>
                    <span>${zoneData.event.title}</span>
                  </div>`
                : '';

            const rumorsAttr = JSON.stringify(zoneData.rumors).replace(/"/g, '&quot;');

            zoneCard.innerHTML = `
                <div class="zone-card-header">
                    <h4>${zoneName}</h4>
                    <div>
                        ${isCurrent ? '<span class="zone-tag current-tag">CURRENT</span>' : ''}
                        ${!canAccess ? `<span class="zone-tag lock-tag">⚡ ${zoneData.respectReq} REQ</span>` : ''}
                    </div>
                </div>
                <p class="zone-description">${zoneData.description}</p>
                ${eventHtml}
                ${shipmentHtml}
                <div class="zone-stats-grid">
                    <div class="zone-stat">
                        <span class="stat-label">Control</span>
                        <span class="stat-value">${zoneData.gangControl}</span>
                    </div>
                    <div class="zone-stat">
                        <span class="stat-label">Heat</span>
                        <div class="heat-bar-container">
                            <div class="heat-bar-fill" style="width: ${zoneData.heatLevel * 10}%"></div>
                        </div>
                    </div>
                    <div class="zone-stat">
                        <span class="stat-label">Prices</span>
                        <span class="stat-value price-trend ${zoneData.drugPrices.toLowerCase()}">${zoneData.drugPrices}</span>
                    </div>
                </div>
                <div class="zone-intel-feed-container">
                    <div class="zone-intel-feed" data-rumors="${rumorsAttr}">
                         <!-- Intel injected by JS -->
                    </div>
                </div>
                <div class="zone-actions">
                    ${!isCurrent && canAccess ? `<button class="zone-action-btn travel-btn" data-city="${selectedCity}" data-area="${zoneName}">Travel</button>` : ''}
                </div>
            `;
            zonesGrid.appendChild(zoneCard);
        });
        
        zoneDetails.appendChild(zonesGrid);
        layout.appendChild(zoneDetails);
        container.appendChild(layout);

        // Add event listeners for the new travel buttons
        container.querySelectorAll('.travel-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget as HTMLElement;
                const city = target.dataset.city;
                const area = target.dataset.area;
                if (city && area) {
                    const newGameState = { ...state.game };
                    newGameState.ui = { ...newGameState.ui, isTravelModalOpen: true, travelDestination: { city, area }};
                    setState({ game: newGameState });
                }
            });
        });

        setupIntelFeeds();
    };

    renderMap();
    return container;
}


// --- Streets Tab Component ---
function StreetsTabContent() {
    const container = document.createElement('div');
    container.className = 'streets-market-container';

    const { currentLocation } = state.game;
    const { maxBags, maxJars } = getStashLimits();
    const { currentBags, currentJars } = getCurrentStashUsage();
    const zoneData = worldData[currentLocation.city]?.zones[currentLocation.area];

    if (!zoneData) {
        container.innerHTML = `<p>Error: Could not load market data for this zone.</p>`;
        return container;
    }
    
    let priceModifier = 1.0;
    const priceStatus = zoneData.drugPrices || 'Stable';
    switch (priceStatus) {
        case 'Surging': priceModifier = 1.5; break;
        case 'Plummeting': priceModifier = 0.5; break;
    }

    const solidDrugs = Object.values(drugData).filter(d => d.type === 'solid');
    const liquidDrugs = Object.values(drugData).filter(d => d.type === 'liquid');

    const createMarketItem = (drug) => {
        const currentPrice = Math.round(drug.basePrice * priceModifier);
        const playerStock = state.game.stash[drug.name] || 0;
        const isSolid = drug.type === 'solid';
        const unit = isSolid ? drugSlang.bags.singular : drugSlang.jars.singular;
        const maxBuy = calculateMaxBuy(drug, state.game, priceModifier);

        return `
            <div class="market-item" data-drug-name="${drug.name}">
                 <div class="market-item-header">
                    <div class="market-item-info">
                        <h4>${drug.name}</h4>
                        <p>${drug.description}</p>
                    </div>
                    <div class="market-item-price">
                        <span>💎 ${currentPrice.toLocaleString()}</span>
                        <small>/ ${unit}</small>
                    </div>
                </div>
                <div class="market-item-stock">
                    <span>Your Stock:</span>
                    <span>${playerStock}</span>
                </div>
                <div class="market-item-actions">
                    <div class="action-control">
                        <span class="action-label">BUY</span>
                        <input type="number" class="quantity-input" data-op="buy" min="1" ${maxBuy === 0 ? 'disabled' : ''} placeholder="Qty">
                        <button class="btn-small" data-action="buy" ${maxBuy === 0 ? 'disabled' : ''}>Buy</button>
                        <button class="btn-small" data-action="buy-max" ${maxBuy === 0 ? 'disabled' : ''}>Max</button>
                    </div>
                    <div class="action-control">
                        <span class="action-label">SELL</span>
                        <input type="number" class="quantity-input" data-op="sell" min="1" ${playerStock === 0 ? 'disabled' : ''} placeholder="Qty">
                        <button class="btn-small" data-action="sell" ${playerStock === 0 ? 'disabled' : ''}>Sell</button>
                        <button class="btn-small" data-action="sell-max" ${playerStock === 0 ? 'disabled' : ''}>Max</button>
                    </div>
                </div>
                <div class="market-transaction-preview"></div>
            </div>
        `;
    };

    container.innerHTML = `
        <div class="market-header">
            <h3>Street Market</h3>
            <div class="market-location-info">
                <span>${currentLocation.area}, ${currentLocation.city}</span>
                <span class="market-status ${priceStatus.toLowerCase()}">${priceStatus} Market</span>
            </div>
        </div>
        <div class="market-stash-status">
            <div class="stash-bar-container">
                <span class="stash-bar-label">Bags: 👜 ${currentBags} / ${maxBags}</span>
                <div class="progress-bar"><div class="progress-bar-fill" style="width:${maxBags > 0 ? (currentBags / maxBags) * 100 : 0}%"></div></div>
            </div>
            <div class="stash-bar-container">
                <span class="stash-bar-label">Jars: 💧 ${currentJars} / ${maxJars}</span>
                <div class="progress-bar"><div class="progress-bar-fill respect" style="width:${maxJars > 0 ? (currentJars / maxJars) * 100 : 0}%"></div></div>
            </div>
        </div>
        <div class="market-grid">
            <div class="market-category">
                <h4>Solids & Powders</h4>
                <div class="market-item-list">
                    ${solidDrugs.map(createMarketItem).join('')}
                </div>
            </div>
            <div class="market-category">
                <h4>Liquids & Chems</h4>
                 <div class="market-item-list">
                    ${liquidDrugs.map(createMarketItem).join('')}
                </div>
            </div>
        </div>
    `;

    container.addEventListener('click', (e) => {
        const target = e.target as HTMLButtonElement;
        if (!target.matches('.market-item-actions button')) return;

        const action = target.dataset.action;
        const marketItem = target.closest('.market-item') as HTMLElement;
        const drugName = marketItem.dataset.drugName;

        if (!action || !drugName) return;

        const drug = drugData[drugName];
        if (!drug) return;

        const isBuy = action.startsWith('buy');
        let quantity = 0;

        if (action.endsWith('-max')) {
            if (isBuy) {
                quantity = calculateMaxBuy(drug, state.game, priceModifier);
            } else { // sell-max
                quantity = state.game.stash[drugName] || 0;
            }
        } else {
            const opType = isBuy ? 'buy' : 'sell';
            const input = marketItem.querySelector(`.quantity-input[data-op="${opType}"]`) as HTMLInputElement;
            quantity = parseInt(input.value, 10);
        }

        if (!quantity || isNaN(quantity) || quantity <= 0) return;

        const unitPrice = Math.round(drug.basePrice * priceModifier);
        const { totalCost } = calculateBulkCost(quantity, unitPrice);

        const newGameState = JSON.parse(JSON.stringify(state.game));

        if (isBuy) {
            const { currentBags, currentJars } = getCurrentStashUsage();
            const { maxBags, maxJars } = getStashLimits();
            const maxStorable = drug.type === 'solid' ? maxBags - currentBags : maxJars - currentJars;

            if (quantity > maxStorable) {
                alert('Not enough stash space.');
                return;
            }
            if (newGameState.cypherChips < totalCost) {
                alert('Not enough cypher chips.');
                return;
            }
            newGameState.cypherChips -= totalCost;
            newGameState.stash[drugName] = (newGameState.stash[drugName] || 0) + quantity;
            newGameState.weeklyHighlights.unshift(`Bought ${quantity} ${drug.name} for 💎${totalCost.toLocaleString()}.`);
        } else { // sell
            const playerStock = newGameState.stash[drugName] || 0;
            if (quantity > playerStock) {
                alert('Not enough stock to sell.');
                return;
            }
            newGameState.cypherChips += totalCost;
            newGameState.stash[drugName] -= quantity;
            if (newGameState.stash[drugName] <= 0) {
                delete newGameState.stash[drugName];
            }
            newGameState.weeklyHighlights.unshift(`Sold ${quantity} ${drug.name} for 💎${totalCost.toLocaleString()}.`);
        }
        setState({ game: newGameState });
    });

    container.addEventListener('input', (e) => {
        const target = e.target as HTMLInputElement;
        if (!target.matches('.quantity-input')) return;

        const marketItem = target.closest('.market-item') as HTMLElement;
        const previewEl = marketItem.querySelector('.market-transaction-preview') as HTMLDivElement;
        const drugName = marketItem.dataset.drugName;

        if (!previewEl || !drugName) return;

        const drug = drugData[drugName];
        const quantity = parseInt(target.value, 10);
        const opType = target.dataset.op;

        if (!quantity || isNaN(quantity) || quantity <= 0) {
            previewEl.innerHTML = '';
            return;
        }
        
        const unitPrice = Math.round(drug.basePrice * priceModifier);
        const { totalCost, discountPercent } = calculateBulkCost(quantity, unitPrice);

        let previewText = '';
        if (opType === 'buy') {
            previewText = `Cost: <span class="cost">💎 ${totalCost.toLocaleString()}</span>`;
            if (discountPercent > 0) {
                previewText += ` <span class="discount">(${discountPercent}% off)</span>`;
            }
        } else { // sell
            previewText = `Get: <span class="profit">💎 ${totalCost.toLocaleString()}</span>`;
            if (discountPercent > 0) {
                previewText += ` <span class="discount">(Bulk Sale)</span>`;
            }
        }
        previewEl.innerHTML = previewText;
    });

    return container;
}


// --- Empire Tab Components ---

function CrewManagementPanel() {
    const { crew } = state.game;
    const panel = document.createElement('div');
    panel.className = 'crew-panel';

    if (crew.length === 0) {
        panel.innerHTML = `<p class="empty-state">No crew hired. Find talent on the streets.</p>`;
        return panel;
    }
    
    crew.forEach(member => {
        const card = document.createElement('div');
        card.className = 'crew-card';
        card.innerHTML = `
            <div class="crew-card-header">
                <span class="crew-alias">${member.alias}</span>
                <span class="crew-role">${member.role}</span>
            </div>
            <div class="crew-card-body">
                <div class="crew-stat-row">
                    <span>Loyalty</span>
                    <div class="meter-bar loyalty-bar">
                        <div class="meter-fill loyalty" style="width: ${member.loyalty}%" title="${member.loyalty}%"></div>
                    </div>
                </div>
                <div class="crew-stat-row">
                    <span>Upkeep</span>
                    <span>💠 ${member.upkeep}/wk</span>
                </div>
            </div>
            <div class="crew-card-actions">
                <button class="btn-small" disabled>Assign Task</button>
                <button class="btn-small" disabled>Pay</button>
                <button class="btn-small btn-danger" disabled>Fire</button>
            </div>
        `;
        panel.appendChild(card);
    });

    return panel;
}

function PropertiesManagementPanel() {
    const { properties, cleanCredits, cypherChips, ui } = state.game;
    const panel = document.createElement('div');
    panel.className = 'properties-panel';
    
    // --- Sub-Navigation for Properties ---
    const subNav = document.createElement('nav');
    subNav.className = 'properties-sub-nav';
    const tabs = {
        'OWNED': 'Owned', 
        'LOW': 'Low-End', 
        'MID': 'Mid-End', 
        'HIGH': 'High-End', 
        'WAREHOUSE': 'Warehouses'
    };

    Object.entries(tabs).forEach(([tabId, tabName]) => {
        const btn = document.createElement('button');
        btn.className = `sub-nav-btn ${ui.activeEmpirePropertiesTab === tabId ? 'active' : ''}`;
        btn.textContent = tabName;
        btn.onclick = () => {
            if (state.game.ui.activeEmpirePropertiesTab !== tabId) {
                state.game.ui.activeEmpirePropertiesTab = tabId;
                render(); 
            }
        };
        subNav.appendChild(btn);
    });
    panel.appendChild(subNav);

    const contentArea = document.createElement('div');
    contentArea.className = 'properties-content-area';
    panel.appendChild(contentArea);
    
    // --- Render Content Based on Active Tab ---
    if (ui.activeEmpirePropertiesTab === 'OWNED') {
        if (properties.length === 0) {
            contentArea.innerHTML = `<p class="empty-state">No properties owned. Secure a spot to stash your goods from the market.</p>`;
            return panel;
        }

        properties.forEach((prop, propIndex) => {
            const item = document.createElement('div');
            item.className = 'property-item';

            // --- Storage Expansion Logic ---
            const expansionCost = (prop.capacity ** 2) * 1000;
            const canExpand = cleanCredits >= expansionCost;
            const atMaxCapacity = prop.capacity >= prop.maxCapacity;
            const expandButtonDisabled = !canExpand || atMaxCapacity;

            let expandButtonText = atMaxCapacity ? 'Max Capacity' : `Expand (💠 ${formatCredits(expansionCost)})`;

            // --- Maintenance Logic ---
            const repairCost = calculateRepairCost(prop);
            const canAffordRepair = cleanCredits >= repairCost;
            const needsRepair = prop.condition < 100;
            const repairButtonDisabled = !needsRepair || !canAffordRepair;
            const repairButtonText = needsRepair ? `Repair (💠 ${formatCredits(repairCost)})` : 'Pristine';

            // --- Sell Logic ---
            const sellPrice = prop.cost ? Math.floor(prop.cost * 0.8) : 0;
            
            // --- Operations UI ---
            let operationsHtml = '';
            if (prop.operation === 'none') {
                 const setupCost = prop.cost ? Math.floor(prop.cost * 0.2) : 5000;
                 const canSetupFront = cypherChips >= setupCost;
                 const canSetupTrap = Object.keys(state.game.stash).filter(d => state.game.stash[d] > 0).length > 0;
                 operationsHtml = `
                    <button class="btn-small op-btn establish-front-btn" data-prop-index="${propIndex}" ${!canSetupFront ? 'disabled' : ''}>Establish Front (💎 ${formatCredits(setupCost)})</button>
                    <button class="btn-small op-btn setup-trap-btn" data-prop-index="${propIndex}" ${!canSetupTrap ? 'disabled' : ''}>Set up Trap House</button>
                    <div class="trap-setup-controls" id="trap-setup-${propIndex}" style="display: none;">
                        <!-- Content will be added by event listener -->
                    </div>
                `;
            } else if (prop.operation === 'front') {
                operationsHtml = `
                    <div class="op-details">
                        <span>Income: 💎 ${prop.opDetails?.income}/wk</span>
                        <span>Heat: 🔥 +${prop.opDetails?.heat}/wk</span>
                        <span>Risk: ⚠️ ${prop.opDetails?.risk}%</span>
                    </div>
                    <button class="btn-small op-btn btn-danger shutdown-op-btn" data-prop-index="${propIndex}">Shut Down</button>
                `;
            } else if (prop.operation === 'trap_house' && prop.opDetails?.drugSupplyNeeded) {
                operationsHtml = `
                    <div class="op-details">
                        <span>Selling: ${prop.opDetails.drugSupplyNeeded.quantity} ${drugData[prop.opDetails.drugSupplyNeeded.drug]?.type === 'solid' ? drugSlang.bags.plural : drugSlang.jars.plural} of ${prop.opDetails.drugSupplyNeeded.drug}/wk</span>
                        <span>Income: 💎 ${prop.opDetails.income}/wk</span>
                        <span>Heat: 🔥 +${prop.opDetails.heat}/wk</span>
                        <span>Risk: ⚠️ ${prop.opDetails.risk}%</span>
                    </div>
                    <button class="btn-small op-btn btn-danger shutdown-op-btn" data-prop-index="${propIndex}">Shut Down</button>
                `;
            }


            item.innerHTML = `
                <div class="property-details">
                    <h4 class="property-name">${prop.name}</h4>
                    <div class="property-location">${prop.location.zone}, ${prop.location.city}</div>
                    <div class="property-perk">Perk: ${prop.perk}</div>
                </div>
                <div class="property-stats">
                    <div class="property-stat condition-stat">
                        <span>Condition</span>
                        <div class="meter-bar">
                            <div class="meter-fill" style="width: ${prop.condition}%; background-color: ${getConditionColor(prop.condition)};" title="${prop.condition}%"></div>
                        </div>
                    </div>
                    <div class="property-stat"><span>Capacity</span><span>📦 ${prop.capacity} / ${prop.maxCapacity}</span></div>
                    <div class="property-stat"><span>Upkeep</span><span>💠 ${prop.upkeep}/wk</span></div>
                    <div class="property-stat"><span>Security</span><span>Level ${prop.securityLevel}</span></div>
                    <div class="property-stat"><span>Assigned Crew</span><span>${prop.assignedCrew.length} / ${prop.crewSlots}</span></div>
                </div>
                <div class="property-actions">
                     <div class="action-group">
                         <h5>Management</h5>
                         <button class="btn-small" data-action="expand-storage" data-prop-index="${propIndex}" ${expandButtonDisabled ? 'disabled' : ''}>${expandButtonText}</button>
                         <button class="btn-small" data-action="repair" data-prop-index="${propIndex}" ${repairButtonDisabled ? 'disabled' : ''}>${repairButtonText}</button>
                         <button class="btn-small" data-action="upgrade-security" data-prop-index="${propIndex}" disabled>Upgrade Security</button>
                         <button class="btn-small btn-danger" data-action="sell" data-prop-index="${propIndex}" ${prop.type === 'starter' ? 'disabled' : ''}>Sell (💠${formatCredits(sellPrice)})</button>
                    </div>
                    <div class="action-group">
                         <h5>Operations</h5>
                         ${operationsHtml}
                    </div>
                </div>
            `;
            contentArea.appendChild(item);
        });

    } else { // --- Market View ---
        const marketTier = ui.activeEmpirePropertiesTab.toLowerCase();
        const listings = propertyMarketData.filter(p => p.type === marketTier);
        const ownedPropertyNames = properties.map(p => p.name);

        if (listings.length === 0) {
             contentArea.innerHTML = `<p class="empty-state">No listings for this tier.</p>`;
             return panel;
        }

        listings.forEach(listing => {
            const isOwned = ownedPropertyNames.includes(listing.name);
            const canAfford = cleanCredits >= (listing.cost ?? 0);
            
            const item = document.createElement('div');
            item.className = `property-item for-sale ${isOwned ? 'owned' : ''}`;
            item.innerHTML = `
                 <div class="property-details">
                    <h4 class="property-name">${listing.name}</h4>
                    <div class="property-location">${listing.location.zone}, ${listing.location.city}</div>
                    <div class="property-perk">Perk: ${listing.perk}</div>
                </div>
                <div class="property-stats">
                    <div class="property-stat"><span>Capacity</span><span>📦 ${listing.capacity} / ${listing.maxCapacity} Crates</span></div>
                    <div class="property-stat"><span>Crew Slots</span><span>👥 ${listing.crewSlots}</span></div>
                    <div class="property-stat"><span>Upkeep</span><span>💠 ${listing.upkeep}/wk</span></div>
                    <div class="property-stat"><span>Base Heat</span><span>🔥 ${listing.heatRisk}%</span></div>
                </div>
                <div class="property-purchase-action">
                    <div class="property-cost">💠 ${formatCredits(listing.cost)}</div>
                    <button class="btn-small purchase-property-btn" data-prop-name="${listing.name}" ${isOwned || !canAfford ? 'disabled' : ''}>
                        ${isOwned ? 'Owned' : 'Purchase'}
                    </button>
                </div>
            `;
            contentArea.appendChild(item);
        });
    }


    // --- Event Listeners for Buttons ---
    contentArea.addEventListener('click', (e) => {
        const target = e.target as HTMLButtonElement;
        if (!target.matches('button')) return;

        const action = target.dataset.action;
        const propIndexStr = target.dataset.propIndex;

        if (propIndexStr) {
            const propIndex = parseInt(propIndexStr, 10);
            const prop = state.game.properties[propIndex];
            if (!prop) return;

            const newGameState = JSON.parse(JSON.stringify(state.game));
            
            if (action === 'expand-storage') {
                const expansionCost = (prop.capacity ** 2) * 1000;
                if (newGameState.cleanCredits >= expansionCost && prop.capacity < prop.maxCapacity) {
                    const propToUpdate = newGameState.properties[propIndex];
                    newGameState.cleanCredits -= expansionCost;
                    propToUpdate.capacity += 1;
                    propToUpdate.upkeep += 25;
                    propToUpdate.crateConfig.push('empty');
                    newGameState.weeklyHighlights.unshift(`Expanded ${propToUpdate.name} capacity for 💠${formatCredits(expansionCost)}.`);
                    setState({ game: newGameState });
                }
            } else if (action === 'repair') {
                const repairCost = calculateRepairCost(prop);
                if (newGameState.cleanCredits >= repairCost && prop.condition < 100) {
                    newGameState.cleanCredits -= repairCost;
                    newGameState.properties[propIndex].condition = 100;
                    newGameState.weeklyHighlights.unshift(`Repaired ${prop.name} for 💠${formatCredits(repairCost)}.`);
                    setState({ game: newGameState });
                }
            } else if (action === 'sell') {
                if (prop.type !== 'starter' && confirm(`Are you sure you want to sell ${prop.name} for 💠${formatCredits(prop.cost * 0.8)}?`)) {
                    newGameState.cleanCredits += Math.floor(prop.cost * 0.8);
                    newGameState.properties.splice(propIndex, 1);
                    newGameState.weeklyHighlights.unshift(`Sold ${prop.name} and recovered 💠${formatCredits(prop.cost * 0.8)}.`);
                    setState({ game: newGameState });
                }
            }
        }
    });

    contentArea.querySelectorAll('.purchase-property-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const target = e.currentTarget as HTMLButtonElement;
            const propName = target.dataset.propName!;
            const listing = propertyMarketData.find(p => p.name === propName);
            if (!listing || state.game.cleanCredits < (listing.cost ?? 0)) return;

            const newGameState = JSON.parse(JSON.stringify(state.game));
            newGameState.cleanCredits -= listing.cost;
            const newProperty: Property = {
                ...listing,
                crateConfig: Array(listing.capacity).fill('empty'),
                operation: 'none',
                condition: 100,
                securityLevel: 1,
                assignedCrew: [],
            };
            newGameState.properties.push(newProperty);
            newGameState.weeklyHighlights.unshift(`Purchased ${listing.name} for 💠${formatCredits(listing.cost)}.`);
            setState({ game: newGameState });
        });
    });

    contentArea.querySelectorAll('.establish-front-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const target = e.currentTarget as HTMLButtonElement;
            const propIndex = parseInt(target.dataset.propIndex!, 10);
            const prop = state.game.properties[propIndex];
            if (!prop) return;

            const setupCost = prop.cost ? Math.floor(prop.cost * 0.2) : 5000;
            if (state.game.cypherChips < setupCost) return;

            const newGameState = JSON.parse(JSON.stringify(state.game));
            const propToUpdate = newGameState.properties[propIndex];
            newGameState.cypherChips -= setupCost;
            
            propToUpdate.operation = 'front';
            propToUpdate.opDetails = {
                income: Math.floor((prop.cost || 50000) * 0.05), // 5% of value per week
                heat: Math.ceil(prop.heatRisk * 0.2), // 20% of base heat per week
                risk: 5 + prop.heatRisk, // Base risk + heat risk
            };
            
            newGameState.weeklyHighlights.unshift(`Established a front at ${prop.name} for 💎${formatCredits(setupCost)}.`);
            setState({ game: newGameState });
        });
    });
    
    contentArea.querySelectorAll('.shutdown-op-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const target = e.currentTarget as HTMLButtonElement;
            const propIndex = parseInt(target.dataset.propIndex!, 10);
            if (isNaN(propIndex)) return;

            const newGameState = JSON.parse(JSON.stringify(state.game));
            const propToUpdate = newGameState.properties[propIndex];
            propToUpdate.operation = 'none';
            delete propToUpdate.opDetails;

            newGameState.weeklyHighlights.unshift(`Shut down operations at ${propToUpdate.name}.`);
            setState({ game: newGameState });
        });
    });

    contentArea.querySelectorAll('.setup-trap-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const target = e.currentTarget as HTMLButtonElement;
            const propIndex = parseInt(target.dataset.propIndex!, 10);
            const controlsDiv = contentArea.querySelector(`#trap-setup-${propIndex}`) as HTMLDivElement;

            if (controlsDiv.style.display === 'none') {
                const availableDrugs = Object.keys(state.game.stash).filter(d => state.game.stash[d] > 0);
                controlsDiv.innerHTML = `
                    <p>Select a drug to sell. This operation will consume 10 units per week from your stash.</p>
                    <select class="trap-drug-select">
                        <option value="">-- Select Drug --</option>
                        ${availableDrugs.map(drugName => `<option value="${drugName}">${drugName}</option>`).join('')}
                    </select>
                    <button class="btn-small confirm-trap-btn" data-prop-index="${propIndex}" disabled>Confirm</button>
                `;
                controlsDiv.style.display = 'block';

                const selectEl = controlsDiv.querySelector('.trap-drug-select') as HTMLSelectElement;
                const confirmBtn = controlsDiv.querySelector('.confirm-trap-btn') as HTMLButtonElement;
                selectEl.onchange = () => {
                    confirmBtn.disabled = selectEl.value === "";
                };
            } else {
                controlsDiv.style.display = 'none';
                controlsDiv.innerHTML = '';
            }
        });
    });

    contentArea.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        if (target.classList.contains('confirm-trap-btn')) {
            const button = target as HTMLButtonElement;
            const propIndex = parseInt(button.dataset.propIndex!, 10);
            const controlsDiv = button.closest('.trap-setup-controls');
            if(!controlsDiv) return;

            const selectedDrug = (controlsDiv.querySelector('.trap-drug-select') as HTMLSelectElement).value;

            if (!selectedDrug) return;

            const newGameState = JSON.parse(JSON.stringify(state.game));
            const propToUpdate = newGameState.properties[propIndex];
            const drugInfo = drugData[selectedDrug];
            const weeklySaleQuantity = 10;

            propToUpdate.operation = 'trap_house';
            propToUpdate.opDetails = {
                income: Math.floor(drugInfo.basePrice * weeklySaleQuantity * 1.2), // 20% markup
                heat: Math.ceil(drugInfo.basePrice / 150),
                risk: 5 + Math.floor(drugInfo.basePrice / 100),
                drugSupplyNeeded: {
                    drug: selectedDrug,
                    quantity: weeklySaleQuantity,
                }
            };

            newGameState.weeklyHighlights.unshift(`Set up a trap house at ${propToUpdate.name} to sell ${selectedDrug}.`);
            setState({ game: newGameState });
        }
    });

    return panel;
}

function StashManagementPanel() {
    const { properties, stash } = state.game;
    const panel = document.createElement('div');
    panel.className = 'stash-panel';

    const { maxBags, maxJars } = getStashLimits();
    const { currentBags, currentJars } = getCurrentStashUsage();
    
    const solidInventory = Object.entries(stash).filter(([name,]) => drugData[name]?.type === 'solid');
    const liquidInventory = Object.entries(stash).filter(([name,]) => drugData[name]?.type === 'liquid');

    panel.innerHTML = `
        <div class="stash-overview-widget">
             <div class="stash-bar-container">
                <span class="stash-bar-label">Bags Capacity: 👜 ${currentBags} / ${maxBags}</span>
                <div class="progress-bar"><div class="progress-bar-fill" style="width:${maxBags > 0 ? (currentBags / maxBags) * 100 : 0}%"></div></div>
            </div>
            <div class="stash-bar-container">
                <span class="stash-bar-label">Jars Capacity: 💧 ${currentJars} / ${maxJars}</span>
                <div class="progress-bar"><div class="progress-bar-fill respect" style="width:${maxJars > 0 ? (currentJars / maxJars) * 100 : 0}%"></div></div>
            </div>
        </div>

        <div class="inventory-display">
            <div class="inventory-column">
                <h4>Solids Inventory</h4>
                <div class="inventory-list">
                    ${solidInventory.length > 0 ? solidInventory.map(([name, qty]) => `
                        <div class="inventory-item"><span>${name}</span><span>${qty} ${drugSlang.bags.plural}</span></div>
                    `).join('') : '<p class="empty-state-small">No solids stashed.</p>'}
                </div>
            </div>
            <div class="inventory-column">
                <h4>Liquids Inventory</h4>
                <div class="inventory-list">
                     ${liquidInventory.length > 0 ? liquidInventory.map(([name, qty]) => `
                        <div class="inventory-item"><span>${name}</span><span>${qty} ${drugSlang.jars.plural}</span></div>
                    `).join('') : '<p class="empty-state-small">No liquids stashed.</p>'}
                </div>
            </div>
        </div>
        
        <h4>Crate Configuration</h4>
        <div class="property-config-list">
            ${properties.map((prop, propIndex) => `
                <div class="property-config-item">
                    <h5>${prop.name} (${prop.location.zone}) - ${prop.capacity} Crates</h5>
                    <div class="crate-config-grid">
                        ${prop.crateConfig.map((config, crateIndex) => `
                            <div class="crate-config-slot">
                                <label for="crate-${propIndex}-${crateIndex}">Crate ${crateIndex + 1}</label>
                                <select id="crate-${propIndex}-${crateIndex}" data-prop-index="${propIndex}" data-crate-index="${crateIndex}">
                                    <option value="empty" ${config === 'empty' ? 'selected' : ''}>Empty</option>
                                    <option value="bags" ${config === 'bags' ? 'selected' : ''}>Bags (40 units)</option>
                                    <option value="jars" ${config === 'jars' ? 'selected' : ''}>Jars (50 units)</option>
                                </select>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    panel.querySelectorAll('.crate-config-slot select').forEach(select => {
        select.addEventListener('change', (e) => {
            const target = e.currentTarget as HTMLSelectElement;
            const propIndex = parseInt(target.dataset.propIndex!, 10);
            const crateIndex = parseInt(target.dataset.crateIndex!, 10);
            const newConfig = target.value as 'bags' | 'jars' | 'empty';

            const newGameState = { ...state.game };
            const newProperties = [...newGameState.properties];
            const newProp = { ...newProperties[propIndex] };
            const newCrateConfig = [...newProp.crateConfig];

            // Check if change is valid
            const oldConfig = newCrateConfig[crateIndex];
            newCrateConfig[crateIndex] = newConfig;
            newProp.crateConfig = newCrateConfig;
            newProperties[propIndex] = newProp;
            
            // Temporarily apply change to check validity
            let tempMaxBags = 0;
            let tempMaxJars = 0;
            newProperties.forEach(p => {
                p.crateConfig.forEach(c => {
                    if (c === 'bags') tempMaxBags += 40;
                    if (c === 'jars') tempMaxJars += 50;
                });
            });

            if (currentBags > tempMaxBags || currentJars > tempMaxJars) {
                alert("Cannot change crate type. This would leave some of your stash without storage.");
                target.value = oldConfig; // Revert dropdown
                return;
            }

            // If valid, commit the change
            newGameState.properties = newProperties;
            newGameState.weeklyHighlights.unshift(`Reconfigured a crate at ${newProp.name}.`);
            setState({ game: newGameState });
        });
    });

    return panel;
}

function MoneyFlowPanel() {
    const { crew, properties } = state.game;
    const panel = document.createElement('div');
    panel.className = 'money-flow-panel';

    const crewUpkeep = crew.reduce((acc, m) => acc + m.upkeep, 0);
    const propertyUpkeep = properties.reduce((acc, p) => acc + p.upkeep, 0);
    const totalUpkeep = crewUpkeep + propertyUpkeep;
    
    // Calculated income from operations
    const operationIncome = properties
        .filter(p => p.opDetails)
        .reduce((acc, p) => acc + (p.opDetails?.income || 0), 0);

    // Placeholder income for other activities
    const placeholderActiveIncome = 12000;
    
    const netProfit = (0) - totalUpkeep; // Clean credits P/L
    const netCypher = placeholderActiveIncome + operationIncome;


    panel.innerHTML = `
        <h3>Weekly Report (Est.)</h3>
        <div class="money-flow-grid">
            <div class="flow-category income">
                <h4>Income</h4>
                <div class="flow-item"><span>Active Hustles</span><span class="profit">💎 ${placeholderActiveIncome.toLocaleString()}</span></div>
                <div class="flow-item"><span>Property Ops</span><span class="profit">💎 ${operationIncome.toLocaleString()}</span></div>
            </div>
            <div class="flow-category expenses">
                <h4>Expenses</h4>
                <div class="flow-item"><span>Crew Upkeep</span><span class="loss">- 💠 ${crewUpkeep.toLocaleString()}</span></div>
                <div class="flow-item"><span>Property Upkeep</span><span class="loss">- 💠 ${propertyUpkeep.toLocaleString()}</span></div>
            </div>
            <div class="flow-total">
                 <div class="flow-item net-profit">
                    <span>Net Clean / wk</span>
                    <span class="${netProfit >= 0 ? 'profit' : 'loss'}">
                        ${netProfit >= 0 ? '💠' : '-💠'} ${Math.abs(netProfit).toLocaleString()}
                    </span>
                </div>
                <div class="flow-item net-profit">
                    <span>Net Cypher / wk</span>
                    <span class="${netCypher >= 0 ? 'profit' : 'loss'}">
                        ${netCypher >= 0 ? '💎' : '-💎'} ${Math.abs(netCypher).toLocaleString()}
                    </span>
                </div>
            </div>
        </div>
    `;

    return panel;
}

function EmpireTabContent() {
    const { character, game } = state;
    const { ui } = game;
    const { streetName } = character;
    
    const { currentBags, currentJars } = getCurrentStashUsage();
    const { maxBags, maxJars } = getStashLimits();

    const avgLoyalty = game.crew.length > 0 ? Math.round(game.crew.reduce((acc, member) => acc + member.loyalty, 0) / game.crew.length) : 0;
    const totalCrewUpkeep = game.crew.reduce((acc, member) => acc + member.upkeep, 0);
    const totalPropertyUpkeep = game.properties.reduce((acc, prop) => acc + prop.upkeep, 0);
    const totalUpkeep = totalCrewUpkeep + totalPropertyUpkeep;
    
    const operationIncome = game.properties
        .filter(p => p.opDetails)
        .reduce((acc, p) => acc + (p.opDetails?.income || 0), 0);
    const placeholderProfit = (12500 + operationIncome) - totalUpkeep; // Placeholder value

    const container = document.createElement('div');
    container.className = 'empire-tab-container';
    
    const banner = document.createElement('div');
    banner.className = 'empire-banner';
    banner.innerHTML = `
        <div class="banner-title">
            <span class="banner-icon">👑</span>
            <h2>${streetName || 'Your'}'s Empire</h2>
        </div>
        <div class="banner-stats">
            <div class="banner-stat">
                <span class="stat-label">Crew / Loyalty</span>
                <span class="stat-value">${game.crew.length} / ${avgLoyalty}%</span>
            </div>
            <div class="banner-stat">
                <span class="stat-label">Properties</span>
                <span class="stat-value">${game.properties.length}</span>
            </div>
            <div class="banner-stat">
                <span class="stat-label">Stash</span>
                <span class="stat-value small">B:${currentBags}/${maxBags} | J:${currentJars}/${maxJars}</span>
            </div>
            <div class="banner-stat">
                <span class="stat-label">Weekly P/L (Est)</span>
                <span class="stat-value ${placeholderProfit >= 0 ? 'profit' : 'loss'}">${placeholderProfit >= 0 ? '💎' : '-💎'}${formatCredits(Math.abs(placeholderProfit))}</span>
            </div>
        </div>
    `;

    // --- Sub-Navigation ---
    const subNav = document.createElement('nav');
    subNav.className = 'empire-sub-nav';
    const tabs = ['Stash', 'Crew', 'Properties', 'Money Flow'];
    tabs.forEach(tab => {
        const btn = document.createElement('button');
        const tabId = tab.toUpperCase().replace(' ', '');
        btn.className = `sub-nav-btn ${ui.activeEmpireTab === tabId ? 'active' : ''}`;
        btn.textContent = tab;
        btn.onclick = () => {
            if (state.game.ui.activeEmpireTab !== tabId) {
                state.game.ui.activeEmpireTab = tabId;
                render(); // Re-render to show new panel
            }
        };
        subNav.appendChild(btn);
    });
    
    // --- Content Panel ---
    const contentPanel = document.createElement('div');
    contentPanel.className = 'empire-content-panel';
    
    let activePanel;
    switch (ui.activeEmpireTab) {
        case 'STASH':
            activePanel = StashManagementPanel();
            break;
        case 'CREW':
            activePanel = CrewManagementPanel();
            break;
        case 'PROPERTIES':
            activePanel = PropertiesManagementPanel();
            break;
        case 'MONEYFLOW':
            activePanel = MoneyFlowPanel();
            break;
        default:
            activePanel = document.createElement('p');
            activePanel.textContent = 'Select a category.';
    }
    contentPanel.appendChild(activePanel);

    // --- Event Feed ---
    const eventFeed = document.createElement('div');
    eventFeed.className = 'empire-event-feed';
    const track = document.createElement('div');
    track.className = 'feed-track';
    const itemsContent = game.empireEvents.map(item => `<span>${item}</span>`).join('<span class="separator">///</span>');
    track.innerHTML = itemsContent + itemsContent;
    eventFeed.appendChild(track);
    
    container.appendChild(banner);
    container.appendChild(subNav);
    container.appendChild(contentPanel);
    container.appendChild(eventFeed);

    return container;
}


function OverviewScreen() {
    const { character, game } = state;

    const screenContainer = document.createElement('div');
    screenContainer.className = 'overview-screen';
    
    // --- HUD ---
    const hud = TopHud();
    
    // --- Empire Drawer ---
    const dashboard = EmpireDashboard();

    // --- Main Content Area ---
    const mainContent = document.createElement('main');
    mainContent.className = 'main-content';

    const tabContentContainer = document.createElement('div');
    tabContentContainer.className = 'tab-content';
    const tabContentInner = document.createElement('div');
    tabContentInner.className = 'tab-content-inner';

    switch (game.ui.activeTab) {
        case 'OVERVIEW':
            tabContentInner.appendChild(OverviewTabContent(character, game));
            break;
        case 'MAP':
            tabContentInner.appendChild(MapTabContent());
            break;
        case 'STREETS':
            tabContentInner.appendChild(StreetsTabContent());
            break;
        case 'EMPIRE':
            tabContentInner.appendChild(EmpireTabContent());
            break;
        case 'SOCIAL':
             tabContentInner.innerHTML = `<div style="text-align: center; padding-top: 5rem; color: var(--secondary-text);">Social Features Coming Soon</div>`;
             break;
        default:
            tabContentInner.textContent = 'Error: Unknown tab.';
    }

    tabContentContainer.appendChild(tabContentInner);
    mainContent.appendChild(tabContentContainer);

    // --- FAB & Action Drawer ---
    const fab = FloatingActionButton();
    const actionDrawer = ActionDrawer();

    // --- News Ticker ---
    const ticker = NewsTicker(game.newsTicker);

    // --- Modals ---
    const idModal = IdModal();
    const travelModal = TravelModal();

    screenContainer.append(hud, dashboard, mainContent, fab, actionDrawer, ticker, idModal, travelModal);

    return screenContainer;
}

// --- Main Render Function ---
function render() {
  if (!root) return;
  
  root.innerHTML = '';
  
  let currentScreen;
  switch (state.screen) {
    case 'start':
      currentScreen = StartScreen();
      break;
    case 'intro':
      currentScreen = IntroScreen();
      break;
    case 'creator':
      currentScreen = CreatorScreen();
      break;
    case 'generating':
      currentScreen = GeneratingScreen();
      break;
    case 'review':
      currentScreen = ReviewScreen();
      break;
    case 'storyTwo':
        currentScreen = StoryTwoScreen();
        break;
    case 'overview':
        currentScreen = OverviewScreen();
        break;
    default:
      currentScreen = document.createElement('div');
      currentScreen.textContent = 'Error: Unknown screen state.';
  }
  
  root.appendChild(currentScreen);
}

// --- Initial Load ---
render();