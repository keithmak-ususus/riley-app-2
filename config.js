// Paste your Firebase web app config here (Firebase console → Project settings → Your apps).
// While apiKey is left as "PASTE_ME", the app runs in DEMO mode: data stays on this one device.
export const firebaseConfig = {
  apiKey: "AIzaSyDT2VHhEMJjJiReqkJfKesylh3vdTNK51E",
  authDomain: "project-riley-30890.firebaseapp.com",
  projectId: "project-riley-30890",
  storageBucket: "project-riley-30890.firebasestorage.app",
  messagingSenderId: "824451744965",
  appId: "1:824451744965:web:9e70ddd30e69c410701cac",
  measurementId: "G-N5DHL78REP",
};

// Web push key for phone reminders (Firebase console → Project settings → Cloud Messaging → Web Push certificates →
// Generate key pair, then paste the public key here). It is public by design, not a secret. See the README.
export const vapidKey = "BC_y1tTYCPBcLKJGIbAYzxUGlpe0Eb-bxOpuTAHbq5VLUXWwiMkl_0tDJ4P8H9RTXdyEDzunMNa_1oQEjrJSIh8";

// Defaults – all editable later in the app's Settings.
export const defaults = {
  dogName: "Riley",
  birthDate: "2026-10-19",
  arrivalDate: "2026-12-19",
  adultSize: "medium",       // toy | small | medium | large | giant – tunes the meal advice
  mealsPerDay: 4,
  dailyGrams: 0,             // daily food allowance from the bag's feeding guide (0 = not set yet)
  weeIntervalMin: 60,        // take out every hour while awake (Riley's plan)
  wakeTime: "06:30",         // the suggested routine starts here (and adjusts when a wake-up is logged)
  walksFrom: "",             // YYYY-MM-DD: walks appear in the routine from this date (ask your vet)
  bedtime: "22:00",          // "last thing at night" trip reminder starts 30 min before
  members: [],               // the two people in the household – filled in as each phone joins
  intervals: { worming: 14, flea: 30 },  // days between treatments (follow your vet / product label)
};
