const express = require('express');
const bodyParser = require('body-parser');
const { VoiceResponse } = require('twilio').twiml;
const OpenAI = require('openai');
const { saveAppointment } = require('./firestore');
const { sendConfirmationEmail } = require('./email');
require('dotenv').config();

const app = express();
app.use(bodyParser.urlencoded({ extended: false }));

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

// In-memory session storage (for simplicity)
const sessions = {};

app.post('/voice', async (req, res) => {
  const twiml = new VoiceResponse();
  const callerId = req.body.From;
  const userInput = req.body.SpeechResult || '';

  // Initialize session for new callers
  if (!sessions[callerId]) {
    sessions[callerId] = {
      name: null,
      doctor: null,
      date: null,
      time: null,
      email: null,
      promptHistory: [], // To maintain conversation context
    };
  }

  const session = sessions[callerId];

  // If there is user input, process it
  if (userInput) {
    session.promptHistory.push({ role: 'user', content: userInput });
    try {
      const prompt = `
        You are an AI healthcare receptionist. Your goal is to book an appointment by collecting the following details:
        - Patient Name
        - Doctor Name
        - Date of Appointment
        - Time of Appointment
        - Email Address

        The user has provided the following information so far: ${JSON.stringify(session.promptHistory)}.
        The current state of the appointment details is: ${JSON.stringify(session)}.

        Based on the user's latest input "${userInput}", extract any new or updated information.

        If any information is still missing, ask a clear and polite question to get the missing information.
        If all details (name, doctor, date, time, email) are collected, respond with the complete appointment details in a valid JSON object.
        Do not ask for information you already have.

        Example of a complete JSON response:
        {"name": "John Doe", "doctor": "Dr. Smith", "date": "2025-10-05", "time": "10:00 AM", "email": "john@example.com"}
      `;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: prompt }],
        max_tokens: 150,
        temperature: 0.7,
        response_format: { type: "json_object" },
      });

      const extractedText = response.choices[0].message.content.trim();

      try {
        const extractedDetails = JSON.parse(extractedText);

        // Update session with any non-null extracted details
        for (const key in extractedDetails) {
          if (extractedDetails[key]) {
            session[key] = extractedDetails[key];
          }
        }

      } catch (e) {
        // If parsing fails, it's a follow-up question from the AI
        twiml.say(extractedText);
        session.promptHistory.push({ role: 'assistant', content: extractedText });
        twiml.gather({
          input: 'speech',
          action: '/voice',
          speechTimeout: 'auto',
        });
        res.type('text/xml').send(twiml.toString());
        return;
      }

    } catch (error) {
      console.error('Error with OpenAI:', error.response ? error.response.data : error.message);
      twiml.say('Sorry, I am having trouble understanding. Please try again.');
      res.type('text/xml').send(twiml.toString());
      return;
    }
  }

  // Check for missing information and ask follow-up questions
  if (!session.name) {
    twiml.say('What is the patient\'s name?');
  } else if (!session.doctor) {
    twiml.say('Which doctor would you like to book an appointment with?');
  } else if (!session.date) {
    twiml.say('What date would you like to book the appointment for?');
  } else if (!session.time) {
    twiml.say('What time would you like to book the appointment for?');
  } else if (!session.email) {
    twiml.say('What is your email address so we can send a confirmation?');
  } else {
    // All details are collected, confirm and save
    try {
      await saveAppointment(session);
      await sendConfirmationEmail(session);

      twiml.say(`Your appointment with ${session.doctor} is confirmed for ${session.date} at ${session.time}. A confirmation email has been sent.`);
      delete sessions[callerId]; // Clear session
    } catch (error) {
      console.error('Error during booking:', error);
      twiml.say('Sorry, there was an error booking your appointment. Please try again later.');
    }

    res.type('text/xml').send(twiml.toString());
    return;
  }

  // If information is still missing, gather more input
  twiml.gather({
    input: 'speech',
    action: '/voice',
    speechTimeout: 'auto',
  });

  res.type('text/xml').send(twiml.toString());
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});