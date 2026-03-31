# Conference Room Booking System

A comprehensive, role-based web application for managing conference room bookings across multiple tenants. Built with a modern tech stack featuring a **Django** backend and a **Vite + React** frontend, all containerized with **Docker** for easy deployment and scalability.

##  Features

### Multi-Tenancy & Subscription Management
- **Organization Segregation:** Each organization operates in its isolated environment, ensuring data privacy and integrity.
- **Subscription Tiers:** Flexible subscription plans offering various limits on users, rooms, and features.

### Robust Role-Based Access Control (RBAC)
- **Superadmin:** Global system oversight, managing organizations, subscriptions, and global settings.
- **Manager (Organization Admin):** Full control over a specific organization's rooms, users, and booking approvals.
- **Employee:** Can view room availability, submit booking requests, and manage personal profiles.

### Comprehensive Booking Workflow
- **Interactive Calendar:** Intuitive UI for browsing room availability.
- **Approval System:** Managers can review, approve, or reject booking requests, ensuring optimal room utilization.
- **Conflict Prevention:** Built-in safeguards against double-booking and overlapping reservations.

### Security
- **JWT Authentication:** Secure API access using JSON Web Tokens.
- **Isolated Data:** Strict tenant isolation logic at the backend to prevent cross-organization data leakage.

##  Tech Stack

### Frontend
- **Framework:** Vite + React (TypeScript)
- **Styling:** Tailwind CSS, Shadcn UI / Radix UI
- **State Management:** React Query (TanStack Query), React Hook Form
- **Routing:** React Router v6

### Backend
- **Framework:** Django 6.0, Django REST Framework
- **Database:** SQLite (Default, configurable to PostgreSQL)
- **Authentication:** djangorestframework-simplejwt

### DevOps
- **Containerization:** Docker & Docker Compose
- **Server:** Gunicorn

##  Project Structure

```text
ConfRoomBooking/
├── app/                  # React Frontend Application
│   ├── src/              # Source code (components, pages, services)
│   ├── package.json      # Frontend dependencies
│   ├── vite.config.ts    # Vite configuration
│   └── tailwind.config.ts# Tailwind CSS configuration
├── backend/              # Django Backend Application
│   ├── api/              # API endpoints, serializers, views
│   ├── confroom/         # Core Django project settings
│   ├── manage.py         # Django management script
│   └── requirements.txt  # Python dependencies
├── docker/               # Dockerfiles for frontend and backend
└── docker-compose.yml    # Docker services orchestration
```

##  Getting Started (Docker)

The easiest way to get the application running is by using Docker Compose.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/DarshitA167/ConferenceRoomBookingSystem.git
   cd ConferenceRoomBookingSystem
   ```

2. **Start the containers:**
   ```bash
   docker-compose up --build
   ```

3. **Access the application:**
   - **Frontend:** http://localhost:8080
   - **Backend API:** http://localhost:8000/api

4. **Running Migrations & Creating Superuser:**
   Open a new terminal and run:
   ```bash
   docker-compose exec backend python manage.py migrate
   docker-compose exec backend python manage.py createsuperuser
   ```

##  Manual Setup (Without Docker)

### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

### Frontend
```bash
cd app
npm install
npm run dev
```

## Contributing

Contributions are welcome! Feel free to open issues or submit pull requests with improvements.

## License

This project is licensed under the MIT License.
