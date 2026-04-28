/* =====================================================
   JCS Chemical Industries — Firebase Init (Modular v10)
   =====================================================
   Shared by public site (products.html, activities.html)
   and the admin dashboard (admin.html).

   Usage from a module:
     import { db, auth, storage } from "./firebase-config.js";

   NOTE: The config values below are PUBLIC identifiers.
   Security is enforced by Firestore + Storage rules, not
   by hiding these keys. Replace the placeholder values
   with the real project credentials from the Firebase
   Console → Project Settings → Your apps → Web app.
   ===================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth }       from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore }  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage }    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyAeaIlNp2eZCxN5PzeUCTw_CmZm69EC1Xo",
  authDomain: "jcs-chemical-industries.firebaseapp.com",
  projectId: "jcs-chemical-industries",
  storageBucket: "jcs-chemical-industries.firebasestorage.app",
  messagingSenderId: "113909705211",
  appId: "1:113909705211:web:f03223cb94b664bc82835e",
  measurementId: "G-J9VS34ZWCG"
};

export const app     = initializeApp(firebaseConfig);
export const auth    = getAuth(app);
export const db      = getFirestore(app);
export const storage = getStorage(app);
