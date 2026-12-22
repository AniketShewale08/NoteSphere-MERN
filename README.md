# NoteSphere

Welcome to **NoteSphere**, an innovative note-taking application designed for effortless organization and management of your thoughts and ideas.
Built using the robust MERN stack (MongoDB, Express.js, React.js, Node.js), NoteSphere combines sleek design with dynamic functionality to redefine productivity.

## Project Overview
NoteSphere is not just another note-taking app; it is your digital companion for managing ideas, tasks, and inspirations. 
It features a responsive and user-friendly interface, making it accessible across devices.

## Features
- **Effortless Note Management**: Add, edit, and delete notes seamlessly.
- **Real-time Updates**: Experience smooth performance with real-time data sync.
- **Organize with Tags: Use tags to categorize and quickly retrieve notes.
- **Search Notes: Instantly find notes using the search functionality.
- **Responsive Design**: Optimized for both desktop and mobile devices.
- ** Secure Authentication: User authentication with JWT for secure access.
- ** Data Persistence: Store and retrieve notes from a MongoDB database.
- ** Edit and Delete: Modify and delete notes with a single click.

## Dataset Information
NoteSphere leverages dynamic storage mechanisms powered by MongoDB. No static dataset is required as users create and manage their data interactively.

## Requirements
Below are the prerequisites for running NoteSphere:
- **General Requirements**:
  - Node.js 20.19 or newer
  - npm or yarn
  - MongoDB (local or cloud-based instance)
- **Key Libraries**:
  - React.js
  - Express.js
  - Context API
  - Other utilities like dotenv, cors, and bcrypt.

## Files Included
- **notesphere/**: React frontend (`src/` for code, `public/` for static assets).
- **notesphere-backend/**: Express/MongoDB backend. Its tests are in `__tests__/`.
- **.env.sample** (one in each app): Template for environment variable configuration.
- **.github/workflows/ci.yml**: Runs the backend tests and the frontend build on every pull request.

## How to Run the Project
This repository contains two separate apps: the React frontend in `notesphere/`
and the Express/MongoDB backend in `notesphere-backend/`. Each has its own
dependencies and environment file.

1. Clone the Repository:
   ```bash
   git clone https://github.com/AniketShewale08/NoteSphere-MERN.git
   cd NoteSphere-MERN
   ```

2. Set up and start the backend:
   ```bash
   cd notesphere-backend
   npm install
   cp .env.sample .env   # then fill in the values (see below)
   npm run dev           # starts on http://localhost:5000
   ```
   Backend environment variables (`notesphere-backend/.env`):

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `MONGODB_URL` | Yes | MongoDB connection string, including the database name. |
   | `JWT_SECRET` | Yes | At least 32 characters, or the server refuses to start. |
   | `EMAIL_HOST`, `EMAIL_USER`, `EMAIL_PASS` | In production | SMTP server and login. With `NODE_ENV=production` the server refuses to start without them. |
   | `EMAIL_PORT` | No | Defaults to `587`. Render's free web services block ports 25, 465 and 587, so use a provider that offers another port, such as 2525. |
   | `EMAIL_SECURE` | No | Set to `true` for port 465. Defaults to `false`. |
   | `EMAIL_FROM` | No | Sender shown on emails. Defaults to `NoteSphere <no-reply@localhost>`, so set it when sending real email. |
   | `APP_NAME` | No | Name used in emails. Defaults to `NoteSphere`. |
   | `CLIENT_URL` | In production | Frontend address, used for CORS and for links in emails. Defaults to `http://localhost:3000`. |
   | `PORT` | No | Defaults to `5000`. |

   Generate a `JWT_SECRET` with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Without the email settings, development uses a throwaway [Ethereal](https://ethereal.email)
   inbox: nothing is delivered, and the backend logs a preview link for each email.

3. Set up and start the frontend (in a second terminal):
   ```bash
   cd notesphere
   npm install
   cp .env.sample .env   # optional (see below)
   npm start             # starts on http://localhost:3000
   ```
   The only frontend variable is `REACT_APP_API_URL`, the backend's address. When it is empty,
   the app calls port 5000 on whatever host it was opened from, so local development needs no
   `.env`. Set it before `npm run build` when the backend is hosted elsewhere.

4. Open in Browser:
   Navigate to `http://localhost:3000` to access the application.

## Create the Notes Index
Listing notes relies on an index that the app does **not** create for you: automatic index
creation is turned off in `notesphere-backend/models/Notes.js` so that a deploy never starts an
index build on a live database. The app works without it, but listing slows down as notes
accumulate. Create it once per database, using the same connection string as `MONGODB_URL`:

```bash
mongosh "your_mongodb_connection_string" --eval 'db.notes.createIndex({ user: 1, _id: -1 })'
```

On Atlas you can instead add an index on the `notes` collection with the fields
`{ "user": 1, "_id": -1 }`.

## Running the Tests
```bash
cd notesphere-backend
npm test
```
The tests start the real backend against a temporary in-memory MongoDB, so they need no `.env`
and never touch your data. The MongoDB binary they use is downloaded by `npm install`.

## Contributing
Contributions are welcome! Here’s how you can get involved:
1. Fork the repository.
2. Create a feature branch:
   ```bash
   git checkout -b feature-name
   ```
3. Commit your changes:
   ```bash
   git commit -m "Implemented feature XYZ"
   ```
4. Push the branch:
   ```bash
   git push origin feature-name
   ```
5. Open a pull request.
