// firebase.js

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    getDoc,
    addDoc,
    getDocs,
    query,
    where,
    orderBy,
    limit,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import {
    getStorage,
    ref,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyBm8BOmtS-CnmiRecu5SyLRrIM1_4t_Ytk",
  authDomain: "learning-management-syst-57a51.firebaseapp.com",
  projectId: "learning-management-syst-57a51",
  storageBucket: "learning-management-syst-57a51.firebasestorage.app",
  messagingSenderId: "419406230404",
  appId: "1:419406230404:web:281fa9718cd76ceb48e3d1",
  measurementId: "G-S8PLK5WLLP"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

export {
    auth,
    db,
    storage,
    ref,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject,
    collection,
    doc,
    getDoc,
    addDoc,
    getDocs,
    query,
    where,
    orderBy,
    limit,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
};