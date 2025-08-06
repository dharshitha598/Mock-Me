const express = require('express');
const cors = require('cors');
const mysql = require('mysql2');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const nodemailer = require("nodemailer");
const { OAuth2Client } = require('google-auth-library');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

// Connect to MySQL
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',          // ✅ replace with your MySQL username
  password: '1234',      // ✅ replace with your MySQL password
  database: 'mockme_db',  // ✅ make sure this DB exists
  dateStrings:true
});

db.connect((err) => {
  if (err) {
    console.error('MySQL connection failed:', err.message);
    return;
  }
  console.log('✅ Connected to MySQL database');
});

// Nodemailer Transporter Configuration
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "mockme.team@gmail.com", // Replace with your admin email
    pass: "nudy grtr tqnk svay",   // Replace with your app password
  },
});

// Predefined faculty emails
const facultyEmails = [
  "mockme.interviewer@gmail.com",
  "mockme.interviewer@gmail.com",
  "mockme.interviewer@gmail.com"
];

// Function to select a random faculty email
function getRandomFacultyEmail() {
  const randomIndex = Math.floor(Math.random() * facultyEmails.length);
  return facultyEmails[randomIndex];
}

// Function to send emails
function sendMeetingEmails(userEmail, meetingDate, meetingTime) {
  const selectedFacultyEmail = getRandomFacultyEmail();
  const googleMeetLink = "https://meet.google.com/qss-cqcu-tkn"; // Replace with your actual Meet link

  // Email to the user
  const userMailOptions = {
    from: "mockme.team@gmail.com",
    to: userEmail, 
    subject: "Meeting Scheduled Confirmation",
    text: `Dear User,

Your meeting has been successfully scheduled.

Details:
Date: ${meetingDate}
Time: ${meetingTime}
Google Meet Link: ${googleMeetLink}

Thank you,
MockMe Team`,
  };

  // Email to the faculty
  const facultyMailOptions = {
    from: "mockme.team@gmail.com",
    to: selectedFacultyEmail, // Random faculty email
    subject: "New Meeting Scheduled",
    text: `Dear Faculty,

A new meeting has been scheduled.

Details:
Date: ${meetingDate}
Time: ${meetingTime}
Google Meet Link: ${googleMeetLink}
User: ${userEmail}

Thank you,
MockMe Team`,
  };

  // Send email to the user
  transporter.sendMail(userMailOptions, (error, info) => {
    if (error) {
      console.error("Error sending email to user:", error);
    } else {
      console.log("User email sent:", info.response);
    }
  });

  // Send email to the faculty
  transporter.sendMail(facultyMailOptions, (error, info) => {
    if (error) {
      console.error("Error sending email to faculty:", error);
    } else {
      console.log("Faculty email sent:", info.response);
    }
  });
}

// Signup route
app.post('/api/signup', async (req, res) => {
  const { name, email, password } = req.body;

  if (!(name && email && password)) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const query = 'INSERT INTO users (name, email, password) VALUES (?, ?, ?)';
    db.query(query, [name, email, hashedPassword], (err, results) => {
      if (err) {
        console.error("❌ MySQL Error:", err);
        if (err.code === 'ER_DUP_ENTRY') {
          return res.status(400).json({ message: 'Email already exists.' });
        }
        return res.status(500).json({ message: 'Database error.' });
      }
      res.status(200).json({ message: 'Signup successful!' });
    });
  } catch (err) {
    console.error("❌ Server Error:", err);
    res.status(500).json({ message: 'Server error.' });
  }
});
// Login route
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;

  if (!(email && password)) {
      return res.status(400).json({ message: 'Email and password are required.' });
  }

  const query = 'SELECT * FROM users WHERE email = ?';
  db.query(query, [email], async (err, results) => {
      if (err) {
          console.error('Database error during login:', err);
          return res.status(500).json({ message: 'Internal server error.' ,
            email: email });
      }

      if (results.length === 0) {
        //localStorage.setItem("mockme_user", email);
          return res.status(401).json({ message: 'Invalid email or password.' ,
            email: email });
      }

      const user = results[0];

      // Compare the password with the hashed one in the database
      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) {
          return res.status(401).json({ message: 'Invalid email or password.',
            email: email });
      }

      // Login successful
      res.status(200).json({ message: 'Login successful!' ,
        email: email
   });
  });
});

// Google Sign-In route
const googleClient = new OAuth2Client("997110969280-ofstr7ph5e44impi5d8815mivekk9lvg.apps.googleusercontent.com");

app.post('/api/google-login', async (req, res) => {
  const { token } = req.body;

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: "997110969280-ofstr7ph5e44impi5d8815mivekk9lvg.apps.googleusercontent.com",
    });

    const payload = ticket.getPayload();
    const { email, name } = payload;

    // Optional: Check if user exists in DB, else insert
    const checkQuery = 'SELECT * FROM users WHERE email = ?';
    db.query(checkQuery, [email], (err, results) => {
      if (err) {
        console.error('DB error during Google login:', err);
        return res.status(500).json({ success: false, message: 'Database error.' });
      }

      if (results.length === 0) {
        // New user - insert
        const insertQuery = 'INSERT INTO users (name, email, password) VALUES (?, ?, ?)';
        db.query(insertQuery, [name, email, null], (err) => {
          if (err) {
            console.error('Insert error:', err);
            return res.status(500).json({ success: false, message: 'Insert failed.' });
          }
          return res.status(200).json({ success: true });
        });
      } else {
        // Existing user
        return res.status(200).json({ success: true });
      }
    });
  } catch (error) {
    console.error('Google login error:', error);
    res.status(401).json({ success: false, message: 'Invalid token' });
  }
});

// Schedule meeting route
// Route to schedule a meeting
app.post('/api/schedule-meeting', (req, res) => {
  const { userEmail, meetingDate, meetingTime } = req.body;

  if (!(userEmail && meetingDate && meetingTime)) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  const facultyEmail = getRandomFacultyEmail();
  const googleMeetLink = "https://meet.google.com/qss-cqcu-tkn"; // Replace with your actual Meet link

  // Insert into DB (No meeting topic for now)
  const insertQuery = `
    INSERT INTO meetings (user_email, faculty_email, meeting_date, meeting_time, meet_link)
    VALUES (?, ?, ?, ?, ?)
  `;

  db.query(
    insertQuery,
    [userEmail, facultyEmail, meetingDate, meetingTime, googleMeetLink],
    (err, result) => {
      if (err) {
        console.error('❌ Failed to save meeting:', err);
        return res.status(500).json({ message: 'Failed to save meeting.' });
      }

      sendMeetingEmails(userEmail, meetingDate, meetingTime); // Send emails
      res.status(200).json({ message: 'Meeting scheduled and saved successfully!' });
    }
  );
});


app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});

//past interviews page
// Only fetch meetings for the logged-in user (based on email), no meet_link

// Fetch meetings for a particular user based on user email
// Fetch Meetings history by Email

app.get('/interviewsHistory', (req, res) => {
  const email = req.query.email;

  if (!email) return res.status(400).json({ message: 'Email is required' });

  db.query(
    "SELECT meeting_date, meeting_time FROM meetings WHERE user_email = ?",
    [email],
    (err, results) => {
      if (err) return res.status(500).json({ error: "Database query failed" });

      const past = [];
      const upcoming = [];
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const localToday = `${yyyy}-${mm}-${dd}`;

      results.forEach(({ meeting_date, meeting_time }) => {
        if (meeting_date < localToday) {
          past.push({ meeting_date, meeting_time });
        } else {
          upcoming.push({ meeting_date, meeting_time });
        }
      });

      res.json({ pastInterviews: past, upcomingInterviews: upcoming });
    }
  );
});
