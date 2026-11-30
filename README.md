# TeamOS – AI-Powered Operating System for Teams

<p align="center">
  <strong>A smarter workspace to manage teams, tasks, dependencies, and collaboration.</strong>
</p>

<p align="center">
  <a href="https://team-os-frontend.onrender.com/">
    <strong>🚀 Live Demo</strong>
  </a>
  &nbsp; | &nbsp;
  <a href="https://github.com/Sejaljain208/TeamOS">
    <strong>💻 GitHub Repository</strong>
  </a>
</p>

---

## 📌 About The Project

**TeamOS** is a multi-tenant, AI-powered team management platform designed to bring task management, team collaboration, dependency tracking, and intelligent risk monitoring into one unified workspace.

It combines traditional project management capabilities with AI-powered assistance to help teams organize their work, track task dependencies, communicate in real time, and make better decisions.

The platform provides an interactive environment where teams can manage workflows, visualize task relationships, monitor potential risks, and maintain transparency through audit logs.

## ✨ Key Features

- **Multi-Tenant Workspace:** Provides a structured workspace for managing multiple teams and their activities.
- **Kanban Task Management:** Organize, manage, and track tasks through interactive Kanban boards.
- **BFS Dependency Visualization:** Uses Breadth-First Search (BFS) to explore and visualize task dependencies.
- **Real-Time Communication:** Enables instant team communication using Socket.IO.
- **AI-Powered Risk Alerts:** Identifies potential project risks with an approval-based alert workflow.
- **Prompt Injection Protection:** Includes safeguards against malicious or manipulated AI prompts.
- **Human vs. AI Audit Logs:** Maintains visibility into actions performed by human users and AI.
- **Interactive Dashboard:** Brings important project and team activities together in one workspace.

## 🛠️ Tech Stack

### Frontend
- React.js
- Vite
- React Router
- Axios
- Socket.IO Client
- CSS

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- Socket.IO
- JWT Authentication
- bcryptjs
- Google Gemini API

### Additional Technologies
- Supabase
- REST APIs
- Breadth-First Search (BFS)
- Git & GitHub
- Render

## 🏗️ Project Structure

```text
TeamOS/
│
├── backend/
│   ├── src/
│   │   └── server.js
│   ├── tests/
│   ├── package.json
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
└── README.md
```

## ⚙️ Installation & Setup

Follow these steps to run TeamOS locally.

### 1. Clone the Repository

```bash
git clone https://github.com/Sejaljain208/TeamOS.git
```

```bash
cd TeamOS
```

### 2. Setup the Backend

```bash
cd backend
npm install
```

Configure the required environment variables in a `.env` file according to the backend configuration.

```bash
npm run dev
```

The backend development server will start.

### 3. Setup the Frontend

Open another terminal:

```bash
cd frontend
npm install
```

Start the frontend development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

**Note:** Configure the frontend API base URL and required backend environment variables before running the application. Refer to the source code for the exact configuration keys.

## 🧠 Core Concepts

### 1. Kanban Workflow
Kanban boards provide a visual way to organize tasks and monitor project progress through different workflow stages.

### 2. Breadth-First Search (BFS)
BFS is used to explore task dependency relationships systematically, helping users understand how tasks are connected.

### 3. Real-Time Communication
Socket.IO enables real-time communication between connected team members without requiring manual page refreshes.

### 4. AI-Powered Risk Monitoring
AI integration helps identify potential project risks, while an approval-based workflow keeps important decisions under human control.

### 5. Audit Logging
Human and AI actions are tracked separately to improve transparency, accountability, and monitoring.

## 🎯 Project Goals

- Simplify team and project management.
- Improve collaboration through real-time communication.
- Visualize complex task dependencies.
- Use AI to support project risk identification.
- Maintain transparency through human and AI audit logs.
- Provide a unified workspace for team productivity.

## 🌐 Live Application

**Try TeamOS here:**

🔗 https://team-os-frontend.onrender.com/

## 👩‍💻 Developer

**Sejal Jain**

B.Tech – Information Technology

GitHub: [@Sejaljain208](https://github.com/Sejaljain208)

---

<p align="center">
  <strong>TeamOS – Bringing Teams, Tasks, and Intelligence Together.</strong>
</p>
