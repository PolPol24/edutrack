-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 04, 2026 at 09:55 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `edutrack_rebuild_test`
--

-- --------------------------------------------------------

--
-- Table structure for table `bscs_course_prerequisites`
--

CREATE TABLE `bscs_course_prerequisites` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) UNSIGNED NOT NULL
) ;

--
-- Dumping data for table `bscs_course_prerequisites`
--

INSERT INTO `bscs_course_prerequisites` (`course_id`, `program_id`, `prerequisite_course_id`) VALUES
(15, 'CS-02', 14),
(22, 'CS-02', 12),
(23, 'CS-02', 15),
(24, 'CS-02', 14),
(25, 'CS-02', 16),
(26, 'CS-02', 17),
(28, 'CS-02', 20),
(29, 'CS-02', 13),
(30, 'CS-02', 13),
(30, 'CS-02', 23),
(31, 'CS-02', 23),
(32, 'CS-02', 23),
(33, 'CS-02', 14),
(34, 'CS-02', 16),
(37, 'CS-02', 28),
(38, 'CS-02', 30),
(39, 'CS-02', 31),
(39, 'CS-02', 32),
(40, 'CS-02', 23),
(41, 'CS-02', 32),
(42, 'CS-02', 16),
(43, 'CS-02', 37),
(44, 'CS-02', 39),
(45, 'CS-02', 40),
(46, 'CS-02', 24),
(47, 'CS-02', 23),
(48, 'CS-02', 24),
(50, 'CS-02', 27),
(51, 'CS-02', 37),
(52, 'CS-02', 43),
(52, 'CS-02', 47),
(53, 'CS-02', 40),
(54, 'CS-02', 40),
(56, 'CS-02', 32),
(58, 'CS-02', 56),
(59, 'CS-02', 53),
(60, 'CS-02', 29),
(60, 'CS-02', 31),
(60, 'CS-02', 51),
(61, 'CS-02', 30),
(65, 'CS-02', 30),
(66, 'CS-02', 62);

-- --------------------------------------------------------

--
-- Table structure for table `bsit_course_prerequisites`
--

CREATE TABLE `bsit_course_prerequisites` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) UNSIGNED NOT NULL
) ;

--
-- Dumping data for table `bsit_course_prerequisites`
--

INSERT INTO `bsit_course_prerequisites` (`course_id`, `program_id`, `prerequisite_course_id`) VALUES
(15, 'IT-03', 14),
(22, 'IT-03', 12),
(23, 'IT-03', 15),
(24, 'IT-03', 14),
(25, 'IT-03', 16),
(26, 'IT-03', 17),
(31, 'IT-03', 23),
(32, 'IT-03', 23),
(34, 'IT-03', 16),
(40, 'IT-03', 31),
(41, 'IT-03', 32),
(42, 'IT-03', 16),
(48, 'IT-03', 41),
(50, 'IT-03', 27),
(56, 'IT-03', 72),
(67, 'IT-03', 23),
(68, 'IT-03', 31),
(68, 'IT-03', 67),
(72, 'IT-03', 68),
(73, 'IT-03', 67),
(75, 'IT-03', 13),
(75, 'IT-03', 71),
(76, 'IT-03', 58),
(77, 'IT-03', 24),
(78, 'IT-03', 56),
(79, 'IT-03', 73),
(80, 'IT-03', 48),
(80, 'IT-03', 55),
(80, 'IT-03', 56),
(81, 'IT-03', 68),
(82, 'IT-03', 72),
(83, 'IT-03', 78),
(84, 'IT-03', 80),
(85, 'IT-03', 48),
(85, 'IT-03', 56);

-- --------------------------------------------------------

--
-- Table structure for table `courses`
--

CREATE TABLE `courses` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `course_code` varchar(24) NOT NULL,
  `course_name` varchar(160) NOT NULL,
  `course_description` text NOT NULL,
  `credits` decimal(5,2) UNSIGNED NOT NULL
) ;

--
-- Dumping data for table `courses`
--

INSERT INTO `courses` (`course_id`, `course_code`, `course_name`, `course_description`, `credits`) VALUES
(10, 'GNED 02', 'Ethics', '', 3.00),
(11, 'GNED 05', 'Purposive Communication', '', 3.00),
(12, 'GNED 11', 'Kontesktwalisadong Komunikasyon sa Filipino', '', 3.00),
(13, 'COSC 50', 'Discrete Structures I', '', 3.00),
(14, 'DCIT 21', 'Introduction to Computing', '', 3.00),
(15, 'DCIT 22', 'Computer Programming I', '', 3.00),
(16, 'PATHFIT 1', 'Movement Enhancement', '', 2.00),
(17, 'NSTP 1', 'National Service Training Program 1', '', 3.00),
(18, 'CVSU 101', 'Institutional Orientation (non-credit)', '', 0.00),
(19, 'GNED 01', 'Art Appreciation', '', 3.00),
(20, 'GNED 03', 'Mathematics in the Modern World', '', 3.00),
(21, 'GNED 06', 'Science, Technology and Society', '', 3.00),
(22, 'GNED 12', 'Dalumat Ng/Sa Filipino', '', 3.00),
(23, 'DCIT 23', 'Computer Programming II', '', 3.00),
(24, 'ITEC 50', 'Web Systems and Technologies', '', 3.00),
(25, 'PATHFIT 2', 'Fitness Exercises', '', 2.00),
(26, 'NSTP 2', 'National Service Training Program 2', '', 3.00),
(27, 'GNED 04', 'Mga Babasahin Hinggil sa Kasaysayan ng Pilipinas', '', 3.00),
(28, 'MATH 1', 'Analytic Geometry', '', 3.00),
(29, 'COSC 55', 'Discrete Structures II', '', 3.00),
(30, 'COSC 60', 'Digital Logic Design', '', 3.00),
(31, 'DCIT 50', 'Object Oriented Programming', '', 3.00),
(32, 'DCIT 24', 'Information Management', '', 3.00),
(33, 'INSY 50', 'Fundamentals of Information Systems', '', 3.00),
(34, 'PATHFIT 3', 'Physical Activities towards Health and Fitness 1', '', 2.00),
(35, 'GNED 08', 'Understanding the Self', '', 3.00),
(36, 'GNED 14', 'PanitikangPanlipunan', '', 3.00),
(37, 'MATH 2', 'Calculus', '', 3.00),
(38, 'COSC 65', 'Architecture and Organization', '', 3.00),
(39, 'COSC 70', 'Software Engineering I', '', 3.00),
(40, 'DCIT 25', 'Data Structures and Algorithms', '', 3.00),
(41, 'DCIT 55', 'Advanced Database Management System', '', 3.00),
(42, 'PATHFIT 4', 'Physical Activities towards Health and Fitness 2', '', 2.00),
(43, 'MATH 3', 'Linear Algebra', '', 3.00),
(44, 'COSC 75', 'Software Engineering II', '', 3.00),
(45, 'COSC 80', 'Operating Systems', '', 3.00),
(46, 'COSC 85', 'Networks and Communication', '', 3.00),
(47, 'COSC 101', 'CS Elective 1 (Computer Graphics and Visual Computing)', '', 3.00),
(48, 'DCIT 26', 'Applications Dev\'t and Emerging Technologies', '', 3.00),
(49, 'DCIT 65', 'Social and Professional Issues', '', 3.00),
(50, 'GNED 09', 'Life and Works of Rizal', '', 3.00),
(51, 'MATH 4', 'Experimental Statistics', '', 3.00),
(52, 'COSC 106', 'CS Elective 2 (Introduction to Game Development)', '', 3.00),
(53, 'COSC 90', 'Design and Analysis of Algorithm', '', 3.00),
(54, 'COSC 95', 'Programming Languages', '', 3.00),
(55, 'DCIT 60', 'Methods of Research', '', 3.00),
(56, 'ITEC 85', 'Information Assurance and Security', '', 3.00),
(57, 'COSC 199', 'Practicum', '', 3.00),
(58, 'ITEC 80', 'Human Computer Interaction', '', 3.00),
(59, 'COSC 100', 'Automata Theory and Formal Languages', '', 3.00),
(60, 'COSC 105', 'Intelligent Systems', '', 3.00),
(61, 'COSC 111', 'CS Elective 3 (Internet of Things)', '', 3.00),
(62, 'COSC 200A', 'Undergraduate Thesis I', '', 3.00),
(63, 'GNED 07', 'The Contemporary World', '', 3.00),
(64, 'GNED 10', 'Gender and Society', '', 3.00),
(65, 'COSC 110', 'Numerical and Symbolic Computation', '', 3.00),
(66, 'COSC 200B', 'Undergraduate Thesis II', '', 3.00),
(67, 'ITEC 55', 'Platform Technologies', '', 3.00),
(68, 'ITEC 60', 'Integrated Programming and Technologies 1', '', 3.00),
(69, 'ITEC 65', 'Open Source Technology', '', 3.00),
(70, 'ITEC 70', 'Multimedia Systems', '', 3.00),
(71, 'STAT 2', 'Applied Statistics', '', 3.00),
(72, 'ITEC 75', 'System Integration and Architecture 1', '', 3.00),
(73, 'ITEC 90', 'Network Fundamentals', '', 3.00),
(74, 'INSY 55', 'System Analysis and Design', '', 3.00),
(75, 'ITEC 95', 'Quantitative Methods (Modeling & Simulation)', '', 3.00),
(76, 'ITEC 101', 'IT ELECTIVE 1 (Human Computer Interaction 2)', '', 3.00),
(77, 'ITEC 106', 'IT ELECTIVE 2 (Web System and Technologies 2)', '', 3.00),
(78, 'ITEC 100', 'Information Assurance and Security 2', '', 3.00),
(79, 'ITEC 105', 'Network Management', '', 3.00),
(80, 'ITEC 200A', 'Capstone Project and Research 1', '', 3.00),
(81, 'ITEC 111', 'IT ELECTIVE 3 (Integrated Programming and Technologies 2)', '', 3.00),
(82, 'ITEC 116', 'IT ELECTIVE 4 (Systems Integration and Architecture 2)', '', 3.00),
(83, 'ITEC 110', 'Systems Administration and Maintenance', '', 3.00),
(84, 'ITEC 200B', 'Capstone Project and Research 2', '', 3.00),
(85, 'ITEC 199', 'Practicum (minimum 486 hours)', '', 6.00);

-- --------------------------------------------------------

--
-- Table structure for table `course_prerequisites`
--

CREATE TABLE `course_prerequisites` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `prerequisite_course_id` int(10) UNSIGNED NOT NULL
) ;

-- --------------------------------------------------------

--
-- Table structure for table `course_programs`
--

CREATE TABLE `course_programs` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `minimum_year` tinyint(3) UNSIGNED DEFAULT NULL,
  `minimum_credit_percent` tinyint(3) UNSIGNED DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `course_programs`
--

INSERT INTO `course_programs` (`course_id`, `program_id`, `minimum_year`, `minimum_credit_percent`) VALUES
(10, 'CS-02', NULL, NULL),
(10, 'IT-03', NULL, NULL),
(11, 'CS-02', NULL, NULL),
(11, 'IT-03', NULL, NULL),
(12, 'CS-02', NULL, NULL),
(12, 'IT-03', NULL, NULL),
(13, 'CS-02', NULL, NULL),
(13, 'IT-03', NULL, NULL),
(14, 'CS-02', NULL, NULL),
(14, 'IT-03', NULL, NULL),
(15, 'CS-02', NULL, NULL),
(15, 'IT-03', NULL, NULL),
(16, 'CS-02', NULL, NULL),
(16, 'IT-03', NULL, NULL),
(17, 'CS-02', NULL, NULL),
(17, 'IT-03', NULL, NULL),
(18, 'CS-02', NULL, NULL),
(18, 'IT-03', NULL, NULL),
(19, 'CS-02', NULL, NULL),
(19, 'IT-03', NULL, NULL),
(20, 'CS-02', NULL, NULL),
(20, 'IT-03', NULL, NULL),
(21, 'CS-02', NULL, NULL),
(21, 'IT-03', NULL, NULL),
(22, 'CS-02', NULL, NULL),
(22, 'IT-03', NULL, NULL),
(23, 'CS-02', NULL, NULL),
(23, 'IT-03', NULL, NULL),
(24, 'CS-02', NULL, NULL),
(24, 'IT-03', NULL, NULL),
(25, 'CS-02', NULL, NULL),
(25, 'IT-03', NULL, NULL),
(26, 'CS-02', NULL, NULL),
(26, 'IT-03', NULL, NULL),
(27, 'CS-02', NULL, NULL),
(27, 'IT-03', NULL, NULL),
(28, 'CS-02', NULL, NULL),
(29, 'CS-02', NULL, NULL),
(30, 'CS-02', NULL, NULL),
(31, 'CS-02', NULL, NULL),
(31, 'IT-03', NULL, NULL),
(32, 'CS-02', NULL, NULL),
(32, 'IT-03', NULL, NULL),
(33, 'CS-02', NULL, NULL),
(34, 'CS-02', NULL, NULL),
(34, 'IT-03', NULL, NULL),
(35, 'CS-02', NULL, NULL),
(35, 'IT-03', NULL, NULL),
(36, 'CS-02', NULL, NULL),
(37, 'CS-02', NULL, NULL),
(38, 'CS-02', NULL, NULL),
(39, 'CS-02', NULL, NULL),
(40, 'CS-02', NULL, NULL),
(40, 'IT-03', NULL, NULL),
(41, 'CS-02', NULL, NULL),
(41, 'IT-03', NULL, NULL),
(42, 'CS-02', NULL, NULL),
(42, 'IT-03', NULL, NULL),
(43, 'CS-02', NULL, NULL),
(44, 'CS-02', NULL, NULL),
(45, 'CS-02', NULL, NULL),
(46, 'CS-02', NULL, NULL),
(47, 'CS-02', NULL, NULL),
(48, 'CS-02', NULL, NULL),
(48, 'IT-03', NULL, NULL),
(49, 'CS-02', NULL, NULL),
(49, 'IT-03', 3, NULL),
(50, 'CS-02', NULL, NULL),
(50, 'IT-03', NULL, NULL),
(51, 'CS-02', NULL, NULL),
(52, 'CS-02', NULL, NULL),
(53, 'CS-02', NULL, NULL),
(54, 'CS-02', NULL, NULL),
(55, 'CS-02', 3, NULL),
(55, 'IT-03', 3, NULL),
(56, 'CS-02', NULL, NULL),
(56, 'IT-03', NULL, NULL),
(57, 'CS-02', 3, NULL),
(58, 'CS-02', NULL, NULL),
(58, 'IT-03', 3, NULL),
(59, 'CS-02', NULL, NULL),
(60, 'CS-02', NULL, NULL),
(61, 'CS-02', NULL, NULL),
(62, 'CS-02', 4, NULL),
(63, 'CS-02', NULL, NULL),
(63, 'IT-03', NULL, NULL),
(64, 'CS-02', NULL, NULL),
(64, 'IT-03', NULL, NULL),
(65, 'CS-02', NULL, NULL),
(66, 'CS-02', NULL, NULL),
(67, 'IT-03', NULL, NULL),
(68, 'IT-03', NULL, NULL),
(69, 'IT-03', 2, NULL),
(70, 'IT-03', 2, NULL),
(71, 'IT-03', 2, NULL),
(72, 'IT-03', NULL, NULL),
(73, 'IT-03', NULL, NULL),
(74, 'IT-03', 3, NULL),
(75, 'IT-03', NULL, NULL),
(76, 'IT-03', NULL, NULL),
(77, 'IT-03', NULL, NULL),
(78, 'IT-03', NULL, NULL),
(79, 'IT-03', NULL, NULL),
(80, 'IT-03', NULL, 70),
(81, 'IT-03', NULL, NULL),
(82, 'IT-03', NULL, NULL),
(83, 'IT-03', NULL, NULL),
(84, 'IT-03', NULL, NULL),
(85, 'IT-03', NULL, 70);

-- --------------------------------------------------------

--
-- Table structure for table `course_program_prerequisites`
--

CREATE TABLE `course_program_prerequisites` (
  `course_id` int(10) UNSIGNED NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `prerequisite_course_id` int(10) UNSIGNED NOT NULL
) ;

-- --------------------------------------------------------

--
-- Table structure for table `profile_edit_requests`
--

CREATE TABLE `profile_edit_requests` (
  `edit_request_id` bigint(20) UNSIGNED NOT NULL,
  `application_id` bigint(20) UNSIGNED NOT NULL,
  `changes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`changes`)),
  `status` enum('pending','granted','rejected') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `reviewed_at` datetime DEFAULT NULL,
  `reviewed_by_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `pending_application_id` bigint(20) UNSIGNED GENERATED ALWAYS AS (if(`status` = 'pending',`application_id`,NULL)) STORED
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `profile_edit_requests`
--

INSERT INTO `profile_edit_requests` (`edit_request_id`, `application_id`, `changes`, `status`, `created_at`, `reviewed_at`, `reviewed_by_user_id`) VALUES
(9, 25, '[{\"field\":\"first_name\",\"before\":\"Jefferson Michael\",\"after\":\"Jefferson Nigga\"}]', 'rejected', '2026-12-04 14:28:59', '2026-12-04 22:29:12', 2),
(10, 25, '[{\"field\":\"first_name\",\"before\":\"Jefferson Michael\",\"after\":\"Jefferson Michael Jordan\"}]', 'granted', '2026-12-04 14:30:09', '2026-12-04 22:31:45', 2),
(11, 25, '[{\"field\":\"first_name\",\"before\":\"Jefferson Michael Jordan\",\"after\":\"Jefferson Michael\"}]', 'granted', '2026-12-04 14:32:54', '2026-12-04 22:33:02', 2),
(12, 25, '[{\"field\":\"first_name\",\"before\":\"Jefferson Michael\",\"after\":\"Jefferson Niggas\"},{\"field\":\"last_name\",\"before\":\"Tan\",\"after\":\"Watdadamz\"},{\"field\":\"middle_name\",\"before\":\"Riosa\",\"after\":\"Nigger\"},{\"field\":\"date_of_birth\",\"before\":\"2004-12-15\",\"after\":\"1969-12-15\"}]', 'rejected', '2026-12-04 14:33:56', '2026-12-04 22:36:10', 2),
(13, 25, '[{\"field\":\"junior_high_school\",\"before\":\"\",\"after\":\"Gen. Tomas Mascardo National High School\"},{\"field\":\"junior_high_school_year_graduated\",\"before\":\"\",\"after\":\"2021\"},{\"field\":\"senior_high_school\",\"before\":\"\",\"after\":\"Philippine Christian University - Dasmari\\u00f1as\"},{\"field\":\"senior_high_school_year_graduated\",\"before\":\"\",\"after\":\"2023\"},{\"field\":\"shs_strand\",\"before\":\"\",\"after\":\"TVL\"}]', 'granted', '2026-12-04 20:36:02', '2026-12-05 04:37:03', 2);

-- --------------------------------------------------------

--
-- Table structure for table `programs`
--

CREATE TABLE `programs` (
  `program_id` varchar(10) NOT NULL,
  `program_code` varchar(12) NOT NULL,
  `program_name` varchar(120) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `programs`
--

INSERT INTO `programs` (`program_id`, `program_code`, `program_name`, `is_active`) VALUES
('01382aeb48', 'BSBA-FM', 'Bachelor of Science in Business Administration - Major in Financial Management', 1),
('1d06033cbf', 'BSBA-HRM', 'Bachelor of Science in Business Administration - Major in Human Resources Management', 1),
('8b5621d6ea', 'BSP', 'Bachelor of Science in Psychology', 1),
('c0d96619fc', 'BSBA-MM', 'Bachelor of Science in Business Administration - Major in Marketing Management', 1),
('CS-02', 'BSCS', 'Bachelor of Science in Computer Science', 1),
('IT-03', 'BSIT', 'Bachelor of Science in Information Technology', 1);

-- --------------------------------------------------------

--
-- Table structure for table `schema_migrations`
--

CREATE TABLE `schema_migrations` (
  `migration_id` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `schema_migrations`
--

INSERT INTO `schema_migrations` (`migration_id`) VALUES
('existing-students-bscs');

-- --------------------------------------------------------

--
-- Table structure for table `student_applications`
--

CREATE TABLE `student_applications` (
  `request_id` bigint(20) UNSIGNED NOT NULL,
  `first_name` varchar(80) NOT NULL,
  `last_name` varchar(80) NOT NULL,
  `date_of_birth` date NOT NULL,
  `email` varchar(254) NOT NULL,
  `phone` varchar(40) NOT NULL,
  `program_id` varchar(10) NOT NULL,
  `year_level` tinyint(3) UNSIGNED NOT NULL DEFAULT 1,
  `application_details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`application_details`)),
  `request_status` enum('pending','approved','rejected','revision_required') NOT NULL DEFAULT 'pending',
  `review_note` varchar(500) DEFAULT NULL,
  `reviewed_by_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `reviewed_at` datetime DEFAULT NULL,
  `open_email` varchar(254) GENERATED ALWAYS AS (if(`request_status` in ('pending','approved','revision_required'),`email`,NULL)) STORED,
  `revision_reasons` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`revision_reasons`)),
  `revision_number` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `student_applications`
--

INSERT INTO `student_applications` (`request_id`, `first_name`, `last_name`, `date_of_birth`, `email`, `phone`, `program_id`, `year_level`, `application_details`, `request_status`, `review_note`, `reviewed_by_user_id`, `created_user_id`, `created_at`, `reviewed_at`, `revision_reasons`, `revision_number`) VALUES
(25, 'Jefferson Michael', 'Tan', '2004-12-15', 'jeffersonmichaelriosa07@gmail.com', '09636614632', 'CS-02', 1, '{\"middle_name\":\"Riosa\",\"sex\":\"Male\",\"place_of_birth\":\"Tondo, Manila\",\"permanent_address\":\"Blk 10 Lot 8 Greenplace Homes 2, Malagasang II-B, Imus City, Cavite\",\"civil_status\":\"Single\",\"citizenship\":\"Filipino\",\"religion\":\"Protestant\",\"height_cm\":\"168\",\"weight_kg\":\"69\",\"father_name\":\"Jefferson C. Tan\",\"father_occupation\":\"Driver\",\"mother_name\":\"Mylene R. Tan\",\"mother_occupation\":\"Accountant\",\"language_dialect\":\"Tagalog\",\"emergency_contact_person\":\"Mylene Tan\",\"emergency_contact_no\":\"09636614632\",\"emergency_contact_address\":\"Blk 10 Lot 8 Greenplace Homes 2, Malagasang II-B, Imus City, Cavite\",\"elementary_school\":\"Malagasang II Elementary School\",\"elementary_year_graduated\":\"2017\",\"high_school\":\"Philippine Christian University\",\"high_school_year_graduated\":\"2023\",\"reference_1_name\":\"Person I\",\"reference_1_contact\":\"09123456789\",\"reference_2_name\":\"Person II\",\"reference_2_contact\":\"09123456789\",\"reference_3_name\":\"Person III\",\"reference_3_contact\":\"09123456789\",\"junior_high_school\":\"Gen. Tomas Mascardo National High School\",\"junior_high_school_year_graduated\":\"2021\",\"senior_high_school\":\"Philippine Christian University - Dasmari\\u00f1as\",\"senior_high_school_year_graduated\":\"2023\",\"shs_strand\":\"TVL\"}', 'approved', 'Welcome to the university!', 2, 42, '2026-12-04 13:40:09', '2026-12-04 21:46:00', NULL, 1);

-- --------------------------------------------------------

--
-- Table structure for table `student_application_files`
--

CREATE TABLE `student_application_files` (
  `file_id` bigint(20) UNSIGNED NOT NULL,
  `request_id` bigint(20) UNSIGNED NOT NULL,
  `file_kind` varchar(40) NOT NULL,
  `original_name` varchar(255) NOT NULL,
  `storage_name` char(36) NOT NULL,
  `mime_type` varchar(30) NOT NULL,
  `size_bytes` int(10) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `student_application_files`
--

INSERT INTO `student_application_files` (`file_id`, `request_id`, `file_kind`, `original_name`, `storage_name`, `mime_type`, `size_bytes`) VALUES
(101, 25, 'birth_certificate', 'EXCUSE_LETTER-2025-10-10.pdf', '14b851ceeead59bc202cbeaf3f4edaac.pdf', 'application/pdf', 180993),
(102, 25, 'good_moral_certificate', 'EXCUSE_LETTER-2025-10-10.pdf', '384d7398987924f03408ae941715e962.pdf', 'application/pdf', 180993),
(103, 25, 'medical_certificate', 'EXCUSE_LETTER-2025-10-10.pdf', '59665d8f3b295638636283bb3a2bd6d2.pdf', 'application/pdf', 180993),
(104, 25, 'application_photo', '20240823-1401120121_too_chill_to_kill.jpg', 'c457eaad5bd0065a21df82e5fce9cd14.jpg', 'image/jpeg', 134641),
(105, 25, 'processing_fee_receipt', 'unknown.png', '067c3d75bc708b59c03a0d224e12cb4a.png', 'image/png', 137933);

-- --------------------------------------------------------

--
-- Table structure for table `student_number_sequences`
--

CREATE TABLE `student_number_sequences` (
  `school_year` char(4) NOT NULL,
  `last_number` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `student_number_sequences`
--

INSERT INTO `student_number_sequences` (`school_year`, `last_number`) VALUES
('2026', 11);

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `full_name` varchar(160) NOT NULL,
  `email` varchar(254) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('student','registrar','admin') NOT NULL,
  `account_status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `student_number` char(9) DEFAULT NULL,
  `program_id` varchar(10) DEFAULT NULL,
  `year_level` tinyint(3) UNSIGNED DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  `password_version` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `full_name`, `email`, `password_hash`, `role`, `account_status`, `created_at`, `student_number`, `program_id`, `year_level`, `must_change_password`, `password_version`) VALUES
(1, 'Alex Rivera', 'student@edutrack.edu', '$2y$10$kf49LVB4WILhhNDmHURj3uyNDC8yS0xqMcJC5swc7.bhzqJ0VCnx2', 'student', 'active', '2026-12-04 11:21:53', NULL, NULL, NULL, 0, 1),
(2, 'Jordan Santos', 'registrar@edutrack.edu', '$2y$10$PF1oGJsfiE9Fl4FcCjIQNOBpv5AxqQD9Q2Jl5YJ14pp2pCqWeekqK', 'registrar', 'active', '2026-12-04 11:21:53', NULL, NULL, NULL, 0, 1),
(3, 'Casey Reyes', 'admin@edutrack.edu', '$2y$10$g2tTy4ZuXYbWCFa9T12HCuae1Ck4ZFsqBOjmreZ0/WgRlorOXARzu', 'admin', 'active', '2026-12-04 11:21:53', NULL, NULL, NULL, 0, 1),
(42, 'Jefferson Michael Riosa Tan', 'jmrtan@edutrack.edu', '$2y$10$fUUrJhx9BOt8XnTzMkzBl.lITZMRvaoo/LvY1/h6WXmDD82JUpY9a', 'student', 'active', '2026-12-04 13:40:09', '202600009', 'CS-02', 1, 0, 0);

--
-- Indexes for dumped tables
--

--
-- Indexes for table `bscs_course_prerequisites`
--
ALTER TABLE `bscs_course_prerequisites`
  ADD PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  ADD KEY `fk_bscs_prerequisite_course` (`prerequisite_course_id`);

--
-- Indexes for table `bsit_course_prerequisites`
--
ALTER TABLE `bsit_course_prerequisites`
  ADD PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  ADD KEY `fk_bsit_prerequisite_course` (`prerequisite_course_id`);

--
-- Indexes for table `courses`
--
ALTER TABLE `courses`
  ADD PRIMARY KEY (`course_id`),
  ADD UNIQUE KEY `uq_courses_code` (`course_code`);

--
-- Indexes for table `course_prerequisites`
--
ALTER TABLE `course_prerequisites`
  ADD PRIMARY KEY (`course_id`,`prerequisite_course_id`),
  ADD KEY `fk_course_prerequisite_required` (`prerequisite_course_id`);

--
-- Indexes for table `course_programs`
--
ALTER TABLE `course_programs`
  ADD PRIMARY KEY (`course_id`,`program_id`),
  ADD KEY `fk_course_program_program` (`program_id`);

--
-- Indexes for table `course_program_prerequisites`
--
ALTER TABLE `course_program_prerequisites`
  ADD PRIMARY KEY (`course_id`,`program_id`,`prerequisite_course_id`),
  ADD KEY `fk_program_rule_prerequisite` (`prerequisite_course_id`);

--
-- Indexes for table `profile_edit_requests`
--
ALTER TABLE `profile_edit_requests`
  ADD PRIMARY KEY (`edit_request_id`),
  ADD UNIQUE KEY `uq_pending_profile_edit` (`pending_application_id`),
  ADD KEY `ix_profile_edits_status` (`status`,`edit_request_id`),
  ADD KEY `fk_profile_edit_application` (`application_id`),
  ADD KEY `fk_profile_edit_reviewer` (`reviewed_by_user_id`);

--
-- Indexes for table `programs`
--
ALTER TABLE `programs`
  ADD PRIMARY KEY (`program_id`),
  ADD UNIQUE KEY `uq_program_code` (`program_code`);

--
-- Indexes for table `schema_migrations`
--
ALTER TABLE `schema_migrations`
  ADD PRIMARY KEY (`migration_id`);

--
-- Indexes for table `student_applications`
--
ALTER TABLE `student_applications`
  ADD PRIMARY KEY (`request_id`),
  ADD UNIQUE KEY `uq_application_open_email` (`open_email`),
  ADD UNIQUE KEY `uq_application_created_user` (`created_user_id`),
  ADD KEY `ix_application_status_created` (`request_status`,`created_at`),
  ADD KEY `fk_application_program` (`program_id`),
  ADD KEY `fk_application_reviewer` (`reviewed_by_user_id`);

--
-- Indexes for table `student_application_files`
--
ALTER TABLE `student_application_files`
  ADD PRIMARY KEY (`file_id`),
  ADD UNIQUE KEY `uq_application_file_kind` (`request_id`,`file_kind`),
  ADD UNIQUE KEY `uq_application_storage_name` (`storage_name`);

--
-- Indexes for table `student_number_sequences`
--
ALTER TABLE `student_number_sequences`
  ADD PRIMARY KEY (`school_year`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `uq_users_email` (`email`),
  ADD UNIQUE KEY `uq_users_student_number` (`student_number`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `courses`
--
ALTER TABLE `courses`
  MODIFY `course_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `profile_edit_requests`
--
ALTER TABLE `profile_edit_requests`
  MODIFY `edit_request_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=14;

--
-- AUTO_INCREMENT for table `student_applications`
--
ALTER TABLE `student_applications`
  MODIFY `request_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=28;

--
-- AUTO_INCREMENT for table `student_application_files`
--
ALTER TABLE `student_application_files`
  MODIFY `file_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=116;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=45;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `bscs_course_prerequisites`
--
ALTER TABLE `bscs_course_prerequisites`
  ADD CONSTRAINT `fk_bscs_prerequisite_assignment` FOREIGN KEY (`course_id`,`program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_bscs_prerequisite_course` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`);

--
-- Constraints for table `bsit_course_prerequisites`
--
ALTER TABLE `bsit_course_prerequisites`
  ADD CONSTRAINT `fk_bsit_prerequisite_assignment` FOREIGN KEY (`course_id`,`program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_bsit_prerequisite_course` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`);

--
-- Constraints for table `course_prerequisites`
--
ALTER TABLE `course_prerequisites`
  ADD CONSTRAINT `fk_course_prerequisite_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_course_prerequisite_required` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`);

--
-- Constraints for table `course_programs`
--
ALTER TABLE `course_programs`
  ADD CONSTRAINT `fk_course_program_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_course_program_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`);

--
-- Constraints for table `course_program_prerequisites`
--
ALTER TABLE `course_program_prerequisites`
  ADD CONSTRAINT `fk_program_rule_course` FOREIGN KEY (`course_id`,`program_id`) REFERENCES `course_programs` (`course_id`, `program_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_program_rule_prerequisite` FOREIGN KEY (`prerequisite_course_id`) REFERENCES `courses` (`course_id`);

--
-- Constraints for table `profile_edit_requests`
--
ALTER TABLE `profile_edit_requests`
  ADD CONSTRAINT `fk_profile_edit_application` FOREIGN KEY (`application_id`) REFERENCES `student_applications` (`request_id`),
  ADD CONSTRAINT `fk_profile_edit_reviewer` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `student_applications`
--
ALTER TABLE `student_applications`
  ADD CONSTRAINT `fk_application_program` FOREIGN KEY (`program_id`) REFERENCES `programs` (`program_id`),
  ADD CONSTRAINT `fk_application_reviewer` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_application_student` FOREIGN KEY (`created_user_id`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `student_application_files`
--
ALTER TABLE `student_application_files`
  ADD CONSTRAINT `fk_application_file_request` FOREIGN KEY (`request_id`) REFERENCES `student_applications` (`request_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
