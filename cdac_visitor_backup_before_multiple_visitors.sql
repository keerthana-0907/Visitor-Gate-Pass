-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: localhost    Database: cdac_visitor
-- ------------------------------------------------------
-- Server version	8.0.46

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `cdac_visitor`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `cdac_visitor` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `cdac_visitor`;

--
-- Table structure for table `companies`
--

DROP TABLE IF EXISTS `companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `companies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `companies`
--

LOCK TABLES `companies` WRITE;
/*!40000 ALTER TABLE `companies` DISABLE KEYS */;
INSERT INTO `companies` VALUES (1,'Centre for Development of Advanced Computing (C-DAC), Kolkata',1),(2,'Tata Consultancy Services (TCS)',1);
/*!40000 ALTER TABLE `companies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `departments`
--

DROP TABLE IF EXISTS `departments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `departments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `company_id` int NOT NULL,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_department_company` (`company_id`,`name`),
  CONSTRAINT `departments_ibfk_1` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `departments`
--

LOCK TABLES `departments` WRITE;
/*!40000 ALTER TABLE `departments` DISABLE KEYS */;
INSERT INTO `departments` VALUES (1,1,'Instrumentation and Automation',1),(2,1,'Other / To Be Confirmed',1),(12,1,'Administration',1),(13,1,'Human Resources',1),(14,1,'Finance and Accounts',1),(15,1,'Information Technology',1),(16,1,'Software Development',1),(17,1,'Research and Development',1),(18,1,'Networking',1),(19,1,'Electronics and Hardware',1),(21,2,'Administration',1),(22,2,'Human Resources',1),(23,2,'Finance and Accounts',1),(24,2,'Information Technology',1),(25,2,'Software Development',1),(26,2,'Quality Assurance and Testing',1),(27,2,'Cloud Computing',1),(28,2,'Data Analytics',1),(29,2,'Networking',1),(30,2,'Research and Development',1);
/*!40000 ALTER TABLE `departments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `employees`
--

DROP TABLE IF EXISTS `employees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `employees` (
  `id` int NOT NULL AUTO_INCREMENT,
  `department_id` int NOT NULL,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `designation` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `department_id` (`department_id`),
  CONSTRAINT `employees_ibfk_1` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=356 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `employees`
--

LOCK TABLES `employees` WRITE;
/*!40000 ALTER TABLE `employees` DISABLE KEYS */;
INSERT INTO `employees` VALUES (256,1,'Rahul','Manager','visitor.test.emp001@example.test',1),(257,1,'Priya','Software Engineer','visitor.test.emp002@example.test',1),(258,1,'Arjun','Technical Assistant','visitor.test.emp003@example.test',1),(259,1,'Sneha','Senior Engineer','visitor.test.emp004@example.test',1),(260,1,'Kiran','Project Associate','visitor.test.emp005@example.test',1),(261,2,'Ananya','Manager','visitor.test.emp006@example.test',1),(262,2,'Rohit','Software Engineer','visitor.test.emp007@example.test',1),(263,2,'Divya','Technical Assistant','visitor.test.emp008@example.test',1),(264,2,'Sandeep','Senior Engineer','visitor.test.emp009@example.test',1),(265,2,'Neha','Project Associate','visitor.test.emp010@example.test',1),(266,12,'Vikram','Manager','visitor.test.emp011@example.test',1),(267,12,'Pooja','Software Engineer','visitor.test.emp012@example.test',1),(268,12,'Akash','Technical Assistant','keerthanamekala09@gmail.com',1),(269,12,'Swathi','Senior Engineer','visitor.test.emp014@example.test',1),(270,12,'Manoj','Project Associate','visitor.test.emp015@example.test',1),(271,13,'Kavya','Manager','visitor.test.emp016@example.test',1),(272,13,'Abhishek','Software Engineer','visitor.test.emp017@example.test',1),(273,13,'Meena','Technical Assistant','visitor.test.emp018@example.test',1),(274,13,'Varun','Senior Engineer','visitor.test.emp019@example.test',1),(275,13,'Deepika','Project Associate','visitor.test.emp020@example.test',1),(276,14,'Suresh','Manager','visitor.test.emp021@example.test',1),(277,14,'Nikhil','Software Engineer','visitor.test.emp022@example.test',1),(278,14,'Aishwarya','Technical Assistant','visitor.test.emp023@example.test',1),(279,14,'Praveen','Senior Engineer','visitor.test.emp024@example.test',1),(280,14,'Harsha','Project Associate','visitor.test.emp025@example.test',1),(281,15,'Swetha','Manager','visitor.test.emp026@example.test',1),(282,15,'Ramesh','Software Engineer','visitor.test.emp027@example.test',1),(283,15,'Tejaswini','Technical Assistant','visitor.test.emp028@example.test',1),(284,15,'Gaurav','Senior Engineer','visitor.test.emp029@example.test',1),(285,15,'Monika','Project Associate','visitor.test.emp030@example.test',1),(286,16,'Ajay','Manager','visitor.test.emp031@example.test',1),(287,16,'Keerthi','Software Engineer','visitor.test.emp032@example.test',1),(288,16,'Naveen','Technical Assistant','visitor.test.emp033@example.test',1),(289,16,'Lakshmi','Senior Engineer','visitor.test.emp034@example.test',1),(290,16,'Sanjay','Project Associate','visitor.test.emp035@example.test',1),(291,17,'Sravani','Manager','visitor.test.emp036@example.test',1),(292,17,'Varsha','Software Engineer','visitor.test.emp037@example.test',1),(293,17,'Karthik','Technical Assistant','visitor.test.emp038@example.test',1),(294,17,'Ritika','Senior Engineer','visitor.test.emp039@example.test',1),(295,17,'Abhinav','Project Associate','visitor.test.emp040@example.test',1),(296,18,'Pavan','Manager','visitor.test.emp041@example.test',1),(297,18,'Madhuri','Software Engineer','visitor.test.emp042@example.test',1),(298,18,'Tarun','Technical Assistant','visitor.test.emp043@example.test',1),(299,18,'Shreya','Senior Engineer','visitor.test.emp044@example.test',1),(300,18,'Sai','Project Associate','visitor.test.emp045@example.test',1),(301,19,'Rohini','Manager','visitor.test.emp046@example.test',1),(302,19,'Anil','Software Engineer','visitor.test.emp047@example.test',1),(303,19,'Bhavana','Technical Assistant','visitor.test.emp048@example.test',1),(304,19,'Chaitanya','Senior Engineer','visitor.test.emp049@example.test',1),(305,19,'Nandini','Project Associate','visitor.test.emp050@example.test',1),(306,21,'Mahesh','Manager','visitor.test.emp051@example.test',1),(307,21,'Tanvi','Software Engineer','visitor.test.emp052@example.test',1),(308,21,'Vamsi','Technical Assistant','visitor.test.emp053@example.test',1),(309,21,'Sowmya','Senior Engineer','visitor.test.emp054@example.test',1),(310,21,'Pranav','Project Associate','visitor.test.emp055@example.test',1),(311,22,'Ishita','Manager','visitor.test.emp056@example.test',1),(312,22,'Rakesh','Software Engineer','visitor.test.emp057@example.test',1),(313,22,'Mounika','Technical Assistant','visitor.test.emp058@example.test',1),(314,22,'Aditya','Senior Engineer','visitor.test.emp059@example.test',1),(315,22,'Sakshi','Project Associate','visitor.test.emp060@example.test',1),(316,23,'Nitin','Manager','visitor.test.emp061@example.test',1),(317,23,'Pallavi','Software Engineer','visitor.test.emp062@example.test',1),(318,23,'Varun Kumar','Technical Assistant','visitor.test.emp063@example.test',1),(319,23,'Dinesh','Senior Engineer','visitor.test.emp064@example.test',1),(320,23,'Harini','Project Associate','visitor.test.emp065@example.test',1),(321,24,'Prakash','Manager','visitor.test.emp066@example.test',1),(322,24,'Sushma','Software Engineer','visitor.test.emp067@example.test',1),(323,24,'Ravi','Technical Assistant','visitor.test.emp068@example.test',1),(324,24,'Anusha','Senior Engineer','visitor.test.emp069@example.test',1),(325,24,'Surya','Project Associate','visitor.test.emp070@example.test',1),(326,25,'Geetha','Manager','visitor.test.emp071@example.test',1),(327,25,'Mohan','Software Engineer','visitor.test.emp072@example.test',1),(328,25,'Akshaya','Technical Assistant','visitor.test.emp073@example.test',1),(329,25,'Vivek','Senior Engineer','visitor.test.emp074@example.test',1),(330,25,'Sravya','Project Associate','visitor.test.emp075@example.test',1),(331,26,'Ranjith','Manager','visitor.test.emp076@example.test',1),(332,26,'Nisha','Software Engineer','visitor.test.emp077@example.test',1),(333,26,'Abhiram','Technical Assistant','visitor.test.emp078@example.test',1),(334,26,'Sindhu','Senior Engineer','visitor.test.emp079@example.test',1),(335,26,'Girish','Project Associate','visitor.test.emp080@example.test',1),(336,27,'Teja','Manager','visitor.test.emp081@example.test',1),(337,27,'Sumanth','Software Engineer','visitor.test.emp082@example.test',1),(338,27,'Akhila','Technical Assistant','visitor.test.emp083@example.test',1),(339,27,'Raghu','Senior Engineer','visitor.test.emp084@example.test',1),(340,27,'Navya','Project Associate','visitor.test.emp085@example.test',1),(341,28,'Prathyusha','Manager','visitor.test.emp086@example.test',1),(342,28,'Siddharth','Software Engineer','visitor.test.emp087@example.test',1),(343,28,'Manasa','Technical Assistant','visitor.test.emp088@example.test',1),(344,28,'Bharath','Senior Engineer','visitor.test.emp089@example.test',1),(345,28,'Reshma','Project Associate','visitor.test.emp090@example.test',1),(346,29,'Shankar','Manager','visitor.test.emp091@example.test',1),(347,29,'Anjali','Software Engineer','visitor.test.emp092@example.test',1),(348,29,'Lokesh','Technical Assistant','visitor.test.emp093@example.test',1),(349,29,'Gayathri','Senior Engineer','visitor.test.emp094@example.test',1),(350,29,'Yashwanth','Project Associate','visitor.test.emp095@example.test',1),(351,30,'Rahul','Manager','visitor.test.emp096@example.test',1),(352,30,'Priya','Software Engineer','visitor.test.emp097@example.test',1),(353,30,'Arjun','Technical Assistant','visitor.test.emp098@example.test',1),(354,30,'Sneha','Senior Engineer','visitor.test.emp099@example.test',1),(355,30,'Kiran','Project Associate','visitor.test.emp100@example.test',1);
/*!40000 ALTER TABLE `employees` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `gates`
--

DROP TABLE IF EXISTS `gates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `gates` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `gates`
--

LOCK TABLES `gates` WRITE;
/*!40000 ALTER TABLE `gates` DISABLE KEYS */;
INSERT INTO `gates` VALUES (1,'Main Gate',1),(2,'Staff Entry Gate',1),(3,'Visitor Entry Gate',1);
/*!40000 ALTER TABLE `gates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `qr_passes`
--

DROP TABLE IF EXISTS `qr_passes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `qr_passes` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `application_id` bigint NOT NULL,
  `details_token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `in_token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `out_token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `valid_from` datetime NOT NULL,
  `valid_to` datetime NOT NULL,
  `entry_at` datetime DEFAULT NULL,
  `exit_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pass_application` (`application_id`),
  CONSTRAINT `qr_passes_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `visitor_applications` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `qr_passes`
--

LOCK TABLES `qr_passes` WRITE;
/*!40000 ALTER TABLE `qr_passes` DISABLE KEYS */;
INSERT INTO `qr_passes` VALUES (1,5,'3a48895e668f8cf7639e00aeacdc6e70ac82ed7322afe44ae243e2c3eadbd820','7a07fea891308f72fe24bd6d7b5cb49f4a7c40b35e8be78bd062d80b411e0af5','63d13931d1990ce8293d2930026ced8fff0cd06d5a175337a764ad728ecce0e6','2026-12-21 15:30:00','2026-12-21 16:30:00',NULL,NULL),(2,6,'3137100916fc51bf13b1264367a312e97a34221aa1dcf0c0bdcad5939317d54b','96c2bb28ecdbff1e83bcda929eb82f45d6bc707fabf4760d520a1bfd57a15ab0','b5c2e7cfbaaa78120f7a9fd108d56f92c2505bcabbcdac9576bf9e431bcfb8a8','2026-12-21 14:33:00','2026-12-21 15:33:00',NULL,NULL),(3,7,'5bc960246cfef81aefd96686d0bbbcbc168f8fd78fe5efad4f222f999acde68a','db759916be1fb8e24431f4d5638984e4f1d92c184352fe26b931f9c31b243eb5','955d48be7271f45c1c5432a4d3fb7ddbc8d133841c68537757c8280d49520ea7','2026-12-21 17:00:00','2026-12-21 18:00:00',NULL,NULL),(4,8,'0a8e3e07e04183dbe9dfc4a3364978f1351b5cc8d2aab7e45dee7975ff39f599','1a6898c1d1e8d5a968d02914ea56daa2cc21696ce90cc183550e8d37b35da477','8182df6993d4d659acc2e73a9bb7ad7a6f7f36dd1c90c3bd9cb089338c933294','2026-12-21 17:00:00','2026-12-21 18:00:00',NULL,NULL),(5,9,'c1913ce3cb70b82f25d298c358a1bf9944e80163f1fd3557b56f8c2e83fe1421','10d7733350f17e6a56f35e64b98724140d899a584bda4bfeb77f7d81f4bc7fcb','d00d28ff1a55460eb27bd2aca09aac8693679227a80d65eb334fadfe5aa8fb0d','2027-01-01 17:00:00','2027-01-01 18:00:00',NULL,NULL),(6,10,'91ac6a2bcea85c545df8b2e822c4266a4fc1b6912f590755e47aaebfe462f7a2','e219e33d1f1d035bea254fbfe84522b774c5aeb737c3755e7277d732ec594a93','caf8cf458d3ba1cf023f9ca958756ecfde5d2cffee71495ca1a0359d21f4a949','2026-12-21 17:00:00','2026-12-21 18:00:00',NULL,NULL),(7,11,'846cd46c0d3c40ab96b085fecee3ba5b1e2c0fdfedbb2dfe13775896642c6b05','07c224ae7e8355c80f81740b4b908cf8182a35eb216071f70bf9c3400c6c2b9c','b0ebe4650c10f73e1dd3a45998c0c84df1f26d33158e082c8622dfcfa0b8ad84','2026-12-21 17:00:00','2026-12-21 18:00:00',NULL,NULL),(8,12,'635700d9703ada53c409171260f68ed85496f8f207fb6d400d91ede6ae7150fa','dc8f7123a794593f062eacd851f5f3d2533bda60ebbfc3d27aa21818477ae865','441619d5b2f80ce69435f7f3bc5e8a2ded9eddd77eaf6f59c82e028d22ac09f2','2026-12-21 15:00:00','2026-12-21 16:00:00',NULL,NULL),(9,13,'ec76fa40d59aad5b141c752f2838677f9175ed521c4d345fa8f84900977dcba7','e435d4142c6ffd4fe7337a6de5322fbbbe70805c27177cbfc77bd995695013f9','faa68bbf6b3409b31db3ef0f94aa821489e470cfe4db84f9c5285d372c5f9d0c','2026-12-21 09:50:00','2026-12-21 10:50:00',NULL,NULL),(10,14,'3473d3b0850934ad2958b332e8926372a851cdedac852e78d73a6d5658957880','8ec356b2ae45cb75372a20986d0364c1a34ce7ebe33e4735fd66050ce682ac43','57cf0778f8da44a7454497fe405e5229cfa723044227f962e57e4ec49dd2c792','2026-12-22 10:00:00','2026-12-22 11:00:00',NULL,NULL),(11,15,'60b7241d571eee37ff1ace97b0a72a93f5e56690b098416941c373a75ed1aabb','257970a32dc638ae5a03cb23fb7a51c1dbb4a032f408f05d63ff1588c0997a53','2c7f70d2c8ed717057dc0bc134b957dee667a44278f79123d36ca28944e57370','2026-12-21 10:00:00','2026-12-21 11:00:00',NULL,NULL),(12,16,'347362519de2fb8b9e7e84afe56ce776f33303b46505edd999b7e0e0922b00a0','64ccf826f1c873d689bc9f6b495b85e26a4f3c5180c6d828c3ce7dbad167b465','1922d4d753eadac01c3be42f255a5d5972001e41aee8c49dd9904afbd12ff64c','2026-12-21 16:00:00','2026-12-21 17:00:00',NULL,NULL),(13,17,'48a0c64180f8ec4f57ebb9bfc3c56245f75f30ccf52868ca9b224b910c3d882c','c917ba15839742e30f0bf68a364e82267ac1ffba9c57c2d2eeca8a0058a2596a','852f947a757be803fa491e96871949fc95d2ea1239984bfc22e7dde574f29611','2026-12-22 10:00:00','2026-12-22 11:00:00',NULL,NULL);
/*!40000 ALTER TABLE `qr_passes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `security_guards`
--

DROP TABLE IF EXISTS `security_guards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `security_guards` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `gate_id` int NOT NULL,
  `shift_start` time NOT NULL,
  `shift_end` time NOT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `gate_id` (`gate_id`),
  CONSTRAINT `security_guards_ibfk_1` FOREIGN KEY (`gate_id`) REFERENCES `gates` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `security_guards`
--

LOCK TABLES `security_guards` WRITE;
/*!40000 ALTER TABLE `security_guards` DISABLE KEYS */;
INSERT INTO `security_guards` VALUES (1,'Ramesh Kumar','guard01@example.test',1,'06:00:00','14:00:00',1),(2,'Suresh Reddy','guard02@example.test',1,'14:00:00','22:00:00',1),(3,'Mahesh Rao','guard03@example.test',1,'22:00:00','06:00:00',1),(4,'Ravi Kumar','guard04@example.test',2,'06:00:00','14:00:00',1),(5,'Venkat Rao','guard05@example.test',2,'14:00:00','22:00:00',1),(6,'Prakash Das','guard06@example.test',2,'22:00:00','06:00:00',1),(7,'Anil Sharma','guard07@example.test',3,'06:00:00','14:00:00',1),(8,'Kiran Patel','guard08@example.test',3,'14:00:00','22:00:00',1),(9,'Deepak Singh','guard09@example.test',3,'22:00:00','06:00:00',1),(10,'Manoj Verma','guard10@example.test',3,'08:00:00','16:00:00',1);
/*!40000 ALTER TABLE `security_guards` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `visitor_applications`
--

DROP TABLE IF EXISTS `visitor_applications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visitor_applications` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `application_no` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `company_id` int NOT NULL,
  `department_id` int NOT NULL,
  `employee_id` int NOT NULL,
  `visitor_name` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `visitor_email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `visitor_mobile` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agency_name` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `purpose` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `visit_date` date NOT NULL,
  `visit_time` time NOT NULL,
  `duration_minutes` int DEFAULT '60',
  `status` enum('PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `approval_token_hash` char(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `approval_token_expires` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `id_proof_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `application_no` (`application_no`),
  KEY `company_id` (`company_id`),
  KEY `department_id` (`department_id`),
  KEY `employee_id` (`employee_id`),
  CONSTRAINT `visitor_applications_ibfk_1` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  CONSTRAINT `visitor_applications_ibfk_2` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  CONSTRAINT `visitor_applications_ibfk_3` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `visitor_applications`
--

LOCK TABLES `visitor_applications` WRITE;
/*!40000 ALTER TABLE `visitor_applications` DISABLE KEYS */;
INSERT INTO `visitor_applications` VALUES (1,'CDACKOL/2026/00001',1,13,272,'Mekala Keerthana','mekalakeerthana09@gmail.com','7672047304',NULL,'discussion about a new project idea','2026-12-21','14:30:00',60,'PENDING','1cde5d5e79f68ffb8afaedaaceb028052e63c10a4fd6b5540ac4241bd30fb808','2026-12-23 13:12:26',NULL,'2026-12-21 07:42:26',NULL),(2,'CDACKOL/2026/00002',1,12,268,'Mekala Keerthana','mekalakeerthana09@gmail.com','7672047304',NULL,'new project idea','2026-12-21','14:30:00',60,'PENDING','5ce52c84111e2d034345d6c178a33e050010a0686cd50c014743ad9ff70e3144','2026-12-23 13:18:11',NULL,'2026-12-21 07:48:10',NULL),(3,'CDACKOL/2026/00003',1,12,268,'Mekala Keerthana','mekalakeerthana09@gmail.com','7672047304','ABC technologies','new project idea','2026-12-21','14:30:00',60,'PENDING','ef5388770311fb31f30523cf81e668ae6a6671646fdb3b1b00b18959d73860f0','2026-12-23 13:18:43',NULL,'2026-12-21 07:48:43',NULL),(4,'CDACKOL/2026/00004',1,12,268,'Mekala Keerthana','keerthanamekala09@gmail.com','7672047304','Ab technologies','new project','2026-12-21','14:30:00',60,'PENDING','d3b9128843aea1f09625dd44e07374a7558062cbed91348afdacbb937cf4505d','2026-12-23 13:41:17',NULL,'2026-12-21 08:11:16',NULL),(5,'CDACKOL/2026/00005',1,12,268,'Mekala Keerthana','23761a04a5@nlbrce.ac.in','7672047304','Ab technologies','new project','2026-12-21','15:30:00',60,'APPROVED',NULL,'2026-12-23 13:58:57','2026-12-21 14:33:11','2026-12-21 08:28:56',NULL),(6,'CDACKOL/2026/00006',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','NEW PROJECT','2026-12-21','14:33:00',60,'APPROVED',NULL,'2026-12-23 14:37:22','2026-12-21 14:38:23','2026-12-21 09:07:22',NULL),(7,'CDACKOL/2026/00007',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB technology ','new project','2026-12-21','17:00:00',60,'APPROVED',NULL,'2026-12-23 15:45:56','2026-12-21 15:46:40','2026-12-21 10:15:56',NULL),(8,'CDACKOL/2026/00008',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304',NULL,'project discussion','2026-12-21','17:00:00',60,'APPROVED',NULL,'2026-12-23 16:04:09','2026-12-21 16:05:31','2026-12-21 10:34:09',NULL),(9,'CDACKOL/2026/00009',1,12,268,'Keerthana','23761a04a5@lbrce.ac.in','7672047304',NULL,'project','2027-01-01','17:00:00',60,'APPROVED',NULL,'2026-12-23 16:10:44','2026-12-21 16:11:02','2026-12-21 10:40:44',NULL),(10,'CDACKOL/2026/00010',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project ','2026-12-21','17:00:00',60,'APPROVED',NULL,'2026-12-23 16:18:04','2026-12-21 16:18:27','2026-12-21 10:48:03',NULL),(11,'CDACKOL/2026/00011',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project','2026-12-21','17:00:00',60,'APPROVED',NULL,'2026-12-23 16:20:39','2026-12-21 16:21:00','2026-12-21 10:50:38',NULL),(12,'CDACKOL/2026/00012',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project','2026-12-21','15:00:00',60,'APPROVED',NULL,'2026-12-23 16:23:06','2026-12-21 16:23:24','2026-12-21 10:53:05',NULL),(13,'CDACKOL/2026/00013',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project','2026-12-21','09:50:00',60,'APPROVED',NULL,'2026-12-23 16:27:04','2026-12-21 16:27:30','2026-12-21 10:57:04',NULL),(14,'CDACKOL/2026/00014',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304',NULL,'project','2026-12-22','10:00:00',60,'APPROVED',NULL,'2026-12-23 16:47:41','2026-12-21 16:48:01','2026-12-21 11:17:41',NULL),(15,'CDACKOL/2026/00015',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project','2026-12-21','10:00:00',60,'APPROVED',NULL,'2026-12-23 17:12:15','2026-12-21 17:12:36','2026-12-21 11:42:15',NULL),(16,'CDACKOL/2026/00016',1,12,268,'Mekala Keerthana','23761a04a5@lbrce.ac.in','7672047304','AB','project','2026-12-21','16:00:00',60,'APPROVED',NULL,'2026-12-23 18:02:45','2026-12-21 18:03:26','2026-12-21 12:32:44','4debe1df-cb63-4021-a061-76274e64cf1a.png'),(17,'CDACKOL/2026/00017',1,12,268,'Amitava Akuli','amitava.akuli@gmail.com','9830560405','ABC','abc','2026-12-22','10:00:00',60,'APPROVED',NULL,'2026-12-23 18:35:17','2026-12-21 18:37:30','2026-12-21 13:05:16','5daf8438-2050-4174-a928-217fd0c7c1a0.png'),(18,'CDACKOL/2026/00018',1,12,268,'Mekala Keerthana','23761a04a5@brce.ac.in','7672047304','AB','meet','2026-12-22','17:53:00',120,'PENDING','6141b0a36c5e2fcbe25738d0f753d825428dab0adbe9f8d601b61c533fa2cc4f','2026-12-24 16:53:48',NULL,'2026-12-22 11:23:47','01c2de74-2735-4756-be77-f1ec6d6f2ebe.png');
/*!40000 ALTER TABLE `visitor_applications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `visitor_logs`
--

DROP TABLE IF EXISTS `visitor_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `visitor_logs` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `application_id` bigint NOT NULL,
  `action` enum('IN','OUT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `gate_name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard_name` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `occurred_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `visitor_logs_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `visitor_applications` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `visitor_logs`
--

LOCK TABLES `visitor_logs` WRITE;
/*!40000 ALTER TABLE `visitor_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `visitor_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping events for database 'cdac_visitor'
--

--
-- Dumping routines for database 'cdac_visitor'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-22 23:33:39
