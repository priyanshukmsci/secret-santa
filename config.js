// 1) Paste your Firebase web app settings here (Firebase console → Project settings → Your apps).
//    These values are NOT secrets — security comes from firestore.rules.
export const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID",
};

// 2) Players. If you change this list, change the same list in firestore.rules too.
export const PLAYERS = [
  "Surabhi",
  "Jaspreet",
  "Rizwana",
  "Felica",
  "Shilpa",
  "Jalal",
  "Ashwin",
  "Kevin",
  "Priyanshu",
  "Raj",
];
