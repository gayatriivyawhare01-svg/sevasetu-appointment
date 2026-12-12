
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyDLrlQz8O_PSivOCYr6Ban4Pt5tVQXfny0",
  authDomain: "sevasetu-991a8.firebaseapp.com",
  databaseURL: "https://sevasetu-991a8-default-rtdb.firebaseio.com",
  projectId: "sevasetu-991a8",
  storageBucket: "sevasetu-991a8.firebasestorage.app",
  messagingSenderId: "689636141563",
  appId: "1:689636141563:web:404093384ab0fed471435e",
  measurementId: "G-5PH5KK5QRT"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

isSupported().then((supported) => {
  if (supported) getAnalytics(app);
});
