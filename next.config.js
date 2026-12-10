/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: ".next",
  experimental: { cpus: 1 },
  webpack(config) {
    const directory=require("node:path").dirname(require.resolve("@vladmandic/human"));
    config.resolve.alias["@vladmandic/human-browser$"]=require("node:path").join(directory,"human.esm.js");
    return config;
  },
  async rewrites() {
    return [
      {source:"/api/attendance",destination:"http://127.0.0.1:8085/attendance.php"},
      { source: "/api/enrollment", destination: "http://127.0.0.1:8085/enrollment.php" },
      { source: "/api/grades", destination: "http://127.0.0.1:8085/grades.php" },
      { source: "/api/enrollment-management", destination: "http://127.0.0.1:8085/enrollment_management.php" },
      { source: "/api/academic-settings", destination: "http://127.0.0.1:8085/academic_settings.php" },
      { source: "/api/notifications", destination: "http://127.0.0.1:8085/notifications.php" },
      { source: "/api/dashboard", destination: "http://127.0.0.1:8085/dashboard.php" },
      { source: "/api/session", destination: "http://127.0.0.1:8085/session.php" },
      { source: "/api/otp", destination: "http://127.0.0.1:8085/otp.php" },
      { source: "/api/applications", destination: "http://127.0.0.1:8085/applications.php" },
      { source: "/api/profile-edit-requests", destination: "http://127.0.0.1:8085/profile_edit_requests.php" },
      { source: "/api/registrars", destination: "http://127.0.0.1:8085/registrars.php" },
      { source: "/api/students", destination: "http://127.0.0.1:8085/students.php" },
      { source: "/api/sections", destination: "http://127.0.0.1:8085/sections.php" },
      { source: "/api/programs", destination: "http://127.0.0.1:8085/programs.php" },
      { source: "/api/courses", destination: "http://127.0.0.1:8085/courses.php" },
    ];
  },
};

module.exports = nextConfig;
