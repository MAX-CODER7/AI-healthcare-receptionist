const nodemailer = require('nodemailer');
require('dotenv').config();

// Create a transporter object using the default SMTP transport
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

/**
 * Sends a confirmation email to the patient.
 * @param {object} appointmentDetails - The appointment details.
 */
const sendConfirmationEmail = async (appointmentDetails) => {
  const { name, doctor, date, time, email } = appointmentDetails;

  const mailOptions = {
    from: process.env.GMAIL_USER,
    to: email,
    subject: 'Appointment Confirmation',
    text: `Hi ${name},\n\nYour appointment with ${doctor} is confirmed for ${date} at ${time}.\n\nThank you for choosing our healthcare assistant.`,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log('Confirmation email sent to:', email);
  } catch (error) {
    console.error('Error sending confirmation email:', error);
  }
};

module.exports = { sendConfirmationEmail };