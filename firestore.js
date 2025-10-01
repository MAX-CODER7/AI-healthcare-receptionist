const admin = require('firebase-admin');
require('dotenv').config();

// Initialize Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  }),
});

const db = admin.firestore();

/**
 * Saves an appointment to Firestore.
 * @param {object} appointmentDetails - The appointment details to save.
 * @returns {Promise<string>} The ID of the newly created document.
 */
const saveAppointment = async (appointmentDetails) => {
  try {
    const appointment = {
      ...appointmentDetails,
      createdAt: new Date().toISOString(),
    };
    const docRef = await db.collection('appointments').add(appointment);
    console.log('Appointment saved with ID:', docRef.id);
    return docRef.id;
  } catch (error) {
    console.error('Error saving appointment to Firestore:', error);
    throw new Error('Failed to save appointment.');
  }
};

module.exports = { saveAppointment };