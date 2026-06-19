# Pothole Reporting and AI Analysis System

A comprehensive system for reporting potholes via Telegram bot, managing reports through an admin dashboard, and performing AI-powered depth analysis on pothole images.

## Features

- **Telegram Bot**: Users can report potholes by sending images and details via Telegram
- **Admin Dashboard**: Web interface for admins to view, manage, and analyze pothole reports
- **AI Analysis**: Automatic depth estimation, dimension calculation, and severity classification using machine learning
- **Real-time Communication**: Seamless integration between Node.js backend and Flask AI server
- **Email Notifications**: Automated emails to users when report status changes to "Completed"

## Technologies Used

### Backend (Node.js)
- **Express.js**: Web framework for API and server-side rendering
- **MySQL2**: Database connectivity
- **Axios**: HTTP client for communicating with Flask AI server
- **Nodemailer**: Email sending functionality
- **Express-session**: Session management
- **EJS**: Template engine for rendering analysis results

### Frontend
- **HTML5/CSS3**: Structure and styling
- **Vanilla JavaScript**: Client-side interactions and API calls
- **EJS**: Server-side templating for analysis results

### AI Analysis (Python/Flask)
- **Flask**: Lightweight web framework for AI API
- **PyTorch**: Deep learning framework
- **Transformers (Hugging Face)**: Pre-trained depth estimation model
- **OpenCV**: Computer vision for image processing and contour detection
- **Pillow**: Image manipulation
- **NumPy**: Numerical computations

### Bot
- **Node-telegram-bot-api**: Telegram bot integration
- **Axios**: HTTP requests for image downloads

### Database
- **MySQL**: Relational database for storing user reports and admin data

## Prerequisites

Before running this project, ensure you have the following installed:

- **Node.js** (v14 or higher)
- **Python** (v3.7 or higher)
- **MySQL** server
- **Git** (for cloning the repository)

## Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd pothole_project
   ```

2. **Set up MySQL database:**
   - Create a database named `telegram_bot`
   - Run the SQL script to create tables:
     ```bash
     mysql -u root -p < sql/init.sql
     ```

3. **Install Node.js dependencies:**
   ```bash
   cd backend
   npm install
   npm install ejs
   cd ../bot
   npm install
   cd ../frontend
   npm install
   cd ..
   ```

4. **Install Python dependencies:**
   ```bash
   pip install flask torch torchvision transformers pillow opencv-python numpy
   ```

## Setup

1. **Environment Variables:**
   Create a `.env` file in the `backend` directory with:
   ```
   DASHBOARD_PORT=3000
   SESSION_SECRET=your-secret-key
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-email-password
   DB_HOST=localhost
   DB_USER=root
   DB_PASS=your-db-password
   DB_NAME=telegram_bot
   ```

   Create a `.env` file in the `bot` directory with:
   ```
   BOT_TOKEN=your-telegram-bot-token
   UPLOAD_DIR=./uploads
   DB_HOST=localhost
   DB_USER=root
   DB_PASS=your-db-password
   DB_NAME=telegram_bot
   ```

2. **Telegram Bot Setup:**
   - Create a bot with @BotFather on Telegram
   - Get the BOT_TOKEN and add it to the `.env` file

3. **Email Setup:**
   - Use Gmail or another SMTP service
   - Enable "Less secure app access" or use an app password for Gmail

## Running the Project

The project consists of three main components that need to run simultaneously:

1. **Telegram Bot:**
   ```bash
   cd bot
   node bot.js
   ```

2. **Node.js Backend (Dashboard):**
   ```bash
   cd backend
   node app.js
   ```
   Server runs on http://localhost:3000

3. **Flask AI Server:**
   ```bash
   python app.py
   ```
   Server runs on http://localhost:5000

## Usage

### For Citizens (Telegram Users)
1. Start a chat with the Telegram bot
2. Send `/start` or type "hi" to begin
3. Upload a pothole image
4. Provide ward number, street name, state, and email
5. Receive confirmation and summary

### For Admins
1. Open http://localhost:3000 in a browser
2. Login with admin credentials (default: username=admin, password=admin123)
3. View all pothole reports in the dashboard
4. Click "Analyze" on any image to perform AI analysis
5. View depth map, dimensions, and severity
6. Update report status (Pending → In Progress → Completed)
7. Completed reports trigger email notifications to users

## API Endpoints

### Node.js Backend (Port 3000)
- `GET /`: Redirect to login
- `POST /login`: Admin authentication
- `GET /logout`: Destroy session
- `GET /dashboard.html`: Admin dashboard (protected)
- `GET /reports`: Fetch all reports (JSON)
- `POST /update-status`: Update report status
- `POST /analyze`: Analyze pothole image (communicates with Flask)

### Flask AI Server (Port 5000)
- `POST /analyze`: Perform AI analysis on image
  - Input: `{"image_path": "uploads/filename.jpg"}`
  - Output: `{"status": "success", "depth_image": "filename_depth.jpg", "depth_cm": 7.8, "width_cm": 42.5, "height_cm": 2.1, "severity": "Medium"}`
- `GET /output/<filename>`: Serve processed depth images

## Project Structure

```
pothole_project/
├── backend/                 # Node.js Express server
│   ├── app.js              # Main server file
│   ├── db.js               # Database connection
│   ├── package.json        # Dependencies
│   └── ...
├── bot/                    # Telegram bot
│   ├── bot.js              # Bot logic
│   ├── db.js               # Database connection
│   ├── uploads/            # Image storage
│   └── package.json        # Dependencies
├── frontend/               # Web interface
│   ├── dashboard.html      # Admin dashboard
│   ├── index.html          # Login page
│   ├── analysisResult.ejs  # Analysis results template
│   ├── script.js           # Frontend JavaScript
│   ├── style.css           # Styles
│   └── package.json        # Dependencies
├── sql/                    # Database schema
│   └── init.sql            # SQL setup script
├── app.py                  # Flask AI server
├── outputs/                # AI-generated depth maps
└── README.md               # This file
```

## AI Analysis Details

The AI system uses the "LiheYoung/depth-anything-small-hf" model from Hugging Face to estimate depth from 2D images. It then:

1. Processes the image to generate a depth map
2. Uses OpenCV to find contours and calculate dimensions
3. Applies scaling factors to convert pixels to centimeters
4. Classifies severity based on depth thresholds:
   - Low: < 5cm
   - Medium: 5-10cm
   - High: ≥ 10cm

Note: The scaling factors (PIXEL_TO_CM, DEPTH_SCALE) are approximate and may need calibration for accurate real-world measurements.

## Troubleshooting

- **Database connection errors**: Ensure MySQL is running and credentials are correct
- **Bot not responding**: Check BOT_TOKEN and internet connection
- **AI analysis fails**: Ensure Flask server is running and model is downloaded
- **Email not sending**: Verify email credentials and SMTP settings
- **Images not loading**: Check file paths and static file serving

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For issues or questions, please open an issue on the GitHub repository or contact the development team.
