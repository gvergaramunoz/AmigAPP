import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBGqOla0OF3-Gcnadowisf73Ng66p2higI",
  authDomain: "amigapp-d1e85.firebaseapp.com",
  projectId: "amigapp-d1e85",
  storageBucket: "amigapp-d1e85.firebasestorage.app",
  messagingSenderId: "174330516022",
  appId: "1:174330516022:web:7cab20c5e25ebf8973fe97",
  measurementId: "G-5TWYZQT6Q9"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
const provider = new GoogleAuthProvider();

export const loginWithGoogle = () => signInWithPopup(auth, provider);
export const logoutUser = () => signOut(auth);
export const watchAuth = (callback) => onAuthStateChanged(auth, callback);

export const userDocRef = (uid) => doc(db, "users", uid, "data", "amigapp");

export function subscribeUserData(uid, onData, onError) {
  return onSnapshot(
    userDocRef(uid),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data());
      } else {
        onData({ entries: [], nextSession: null });
      }
    },
    onError
  );
}

export async function saveUserData(uid, payload) {
  await setDoc(userDocRef(uid), payload, { merge: true });
}