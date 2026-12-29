import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// ES Module directory configuration
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// File paths
const logoPath = path.join(__dirname, '../assets/cdac-logo.png');
function getUploadDir() {
  return path.resolve(
    process.env.PRIVATE_UPLOAD_DIR || path.join(__dirname, '../private_uploads')
  );
}

const fontPath = path.join(
  __dirname,
  '../fonts/NotoSansDevanagari-Regular.ttf'
);

// Check required files
if (!fs.existsSync(fontPath)) {
  throw new Error(`Hindi font not found: ${fontPath}`);
}

if (!fs.existsSync(logoPath)) {
  throw new Error(`C-DAC logo not found: ${logoPath}`);
}

const hindiFont = fontPath;

// Format values
function formatValue(value) {
  if (!value) return 'Not specified';

  if (value instanceof Date) {
    return value.toLocaleDateString('en-IN');
  }

  return String(value);
}

function compactValue(value, maxLength) {
  const text = formatValue(value);
  return text.length > maxLength
    ? `${text.slice(0, maxLength - 3)}...`
    : text;
}

function resolveLiveImagePath(filename) {
  if (!filename) return null;

  const fileName = path.basename(filename);
  const uploadDir = getUploadDir();
  const filePath = path.resolve(uploadDir, fileName);
  const extension = path.extname(fileName).toLowerCase();

  if (
    fileName !== filename ||
    !['.jpg', '.jpeg', '.png'].includes(extension) ||
    !filePath.startsWith(`${uploadDir}${path.sep}`) ||
    !fs.existsSync(filePath) ||
    !fs.statSync(filePath).isFile()
  ) {
    throw new Error('The visitor live photo is missing or invalid.');
  }

  return filePath;
}

function drawLivePhoto(doc, imagePath, label, hindi) {
  const x = 478;
  const y = 300;
  const width = 75;
  const height = 95;

  doc.font(hindiFont)
    .fontSize(8)
    .fillColor('#555555')
    .text(label, x, y - 15, { width, align: 'center' });

  doc.roundedRect(x, y, width, height, 3)
    .fillAndStroke('#F3F4F6', '#777777');

  if (imagePath) {
    doc.image(imagePath, x + 3, y + 3, {
      fit: [width - 6, height - 6],
      align: 'center',
      valign: 'center'
    });
  } else {
    doc.font(hindiFont)
      .fontSize(8)
      .fillColor('#555555')
      .text(hindi ? 'फोटो उपलब्ध नहीं' : 'Photo unavailable', x + 4, y + 38, {
        width: width - 8,
        align: 'center'
      });
  }
}

// Convert QR data URL into buffer
function qrBuffer(dataUrl) {
  if (!dataUrl) {
    throw new Error('Visitor QR code is missing.');
  }

  return Buffer.from(
    dataUrl.replace(/^data:image\/png;base64,/, ''),
    'base64'
  );
}

// Draw visitor information fields
function drawField(doc, label, value, x, y, width) {
  doc.font(hindiFont)
    .fontSize(9)
    .fillColor('#555555')
    .text(label, x, y, { width });

  doc.font(hindiFont)
    .fontSize(11)
    .fillColor('#111111')
    .text(formatValue(value), x, y + 16, {
      width,
      height: 35
    });
}

// Draw instructions box
function drawInstructions(doc, instructions, title) {
  const boxX = 36;
  const boxY = 690;
  const boxWidth = 523;
  const boxHeight = 115;

  doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 8)
    .lineWidth(1)
    .strokeColor('#777777')
    .stroke();

  doc.font(hindiFont)
    .fontSize(11)
    .fillColor('#111111')
    .text(title, boxX + 12, boxY + 8);

  let y = boxY + 28;

  instructions.forEach((instruction, index) => {
    doc.font(hindiFont)
      .fontSize(7.5)
      .fillColor('#222222')
      .text(`${index + 1}. ${instruction}`, boxX + 12, y, {
        width: boxWidth - 24,
        height: 17
      });

    y += 16;
  });
}

// Draw ONE QR code for both entry and exit
function drawQrSection(doc, qr, hindi = false) {
  const qrSize = 105;
  const qrX = (595 - qrSize) / 2;
  const qrY = 535;

  doc.image(qrBuffer(qr), qrX, qrY, {
    fit: [qrSize, qrSize]
  });

  doc.font(hindiFont)
    .fontSize(11)
    .fillColor('#111111')
    .text(
      hindi
        ? 'प्रवेश और निकास के लिए इसी QR कोड का उपयोग करें'
        : 'USE THE SAME QR CODE FOR ENTRY AND EXIT',
      45,
      qrY + qrSize + 7,
      {
        width: 505,
        align: 'center'
      }
    );

  doc.font(hindiFont)
    .fontSize(9)
    .fillColor('#555555')
    .text(
      hindi
        ? 'पहली बार स्कैन: प्रवेश | दूसरी बार स्कैन: निकास'
        : 'First scan: ENTRY (IN) | Second scan: EXIT (OUT)',
      45,
      qrY + qrSize + 26,
      {
        width: 505,
        align: 'center'
      }
    );
}

// Draw English or Hindi visitor pass page
function drawPassPage(doc, data, hindi = false) {

  const title = hindi
    ? 'आगंतुक प्रवेश पत्र'
    : 'VISITOR GATE PASS';

  const subtitle = hindi
    ? 'उन्नत संगणन विकास केंद्र - कोलकाता'
    : 'CENTRE FOR DEVELOPMENT OF ADVANCED COMPUTING - KOLKATA';

  const labels = hindi
    ? {
        app: 'आवेदन संख्या',
        visitor: 'आगंतुक का नाम',
        mobile: 'मोबाइल नंबर',
        agency: 'एजेंसी / कंपनी का नाम',
        employee: 'जिस अधिकारी से मिलना है',
        department: 'विभाग',
        purpose: 'बैठक का उद्देश्य / विवरण',
        date: 'बैठक की तारीख',
        livePhoto: 'लाइव फोटो',
        time: 'बैठक का समय',
        from: 'से मान्य',
        to: 'तक मान्य',
        duration: 'अवधि',
        vehicle: 'वाहन / चालक',
        equipment: 'उपकरण',
        hours: 'घंटे'
      }
    : {
        app: 'Application Number',
        visitor: 'Visitor Name',
        mobile: 'Mobile Number',
        agency: 'Agency / Company Name',
        employee: 'Employee / Officer Name',
        department: 'Department',
        purpose: 'Meeting Details / Purpose',
        date: 'Visit Date',
        livePhoto: 'Live Photo',
        time: 'Meeting Time',
        from: 'Valid From',
        to: 'Valid To',
        duration: 'Duration',
        vehicle: 'Vehicle / Driver',
        equipment: 'Equipment',
        hours: 'hours'
      };

  // Blue header
  doc.rect(0, 0, 595, 115)
    .fill('#17365D');

  // C-DAC Logo
  doc.image(logoPath, 45, 22, {
    fit: [65, 65]
  });

  // Header text
  doc.font(hindiFont)
    .fontSize(17)
    .fillColor('#FFFFFF')
    .text('C-DAC KOLKATA', 115, 27, {
      width: 420,
      align: 'center'
    });

  doc.font(hindiFont)
    .fontSize(9)
    .text(subtitle, 115, 53, {
      width: 420,
      align: 'center'
    });

  doc.font(hindiFont)
    .fontSize(16)
    .text(title, 115, 76, {
      width: 420,
      align: 'center'
    });

  doc.fillColor('#111111');

  // Application number
  doc.roundedRect(36, 130, 523, 42, 6)
    .lineWidth(1)
    .strokeColor('#777777')
    .stroke();

  doc.font(hindiFont)
    .fontSize(10)
    .text(labels.app, 48, 138);

  doc.font(hindiFont)
    .fontSize(12)
    .text(formatValue(data.applicationNo), 48, 153);

  // Visitor information
  const leftX = 48;
  const rightX = 310;
  const leftFieldWidth = 235;
  const rightFieldWidth = 155;

  drawField(doc, labels.visitor, data.visitorName, leftX, 195, leftFieldWidth);
  drawField(doc, labels.mobile, data.mobile, rightX, 195, rightFieldWidth);

  drawField(doc, labels.agency, data.agencyName, leftX, 250, leftFieldWidth);
  drawField(doc, labels.employee, data.employeeName, rightX, 250, rightFieldWidth);

  drawField(doc, labels.department, data.departmentName, leftX, 305, leftFieldWidth);
  drawField(doc, labels.purpose, data.purpose, rightX, 305, rightFieldWidth);

  drawField(doc, labels.date, data.visitDate, leftX, 365, leftFieldWidth);
  drawField(doc, labels.time, data.visitTime, rightX, 365, rightFieldWidth);
  drawLivePhoto(doc, data.liveImagePath, labels.livePhoto, hindi);

  // Validity
  doc.roundedRect(36, 405, 523, 1, 0).stroke();

  drawField(doc, labels.from, data.validFrom, leftX, 410, leftFieldWidth);
  drawField(doc, labels.to, data.validTo, rightX, 410, rightFieldWidth);

  doc.font(hindiFont)
    .fontSize(8)
    .fillColor('#555555')
    .text(labels.duration, leftX, 465, { width: leftFieldWidth });
  doc.font(hindiFont)
    .fontSize(9)
    .fillColor('#111111')
    .text(`${Number(data.durationMinutes || 60) / 60} ${labels.hours}`, leftX, 478, {
      width: leftFieldWidth
    });

  doc.font(hindiFont)
    .fontSize(8)
    .fillColor('#555555')
    .text(labels.vehicle, rightX, 465, { width: rightFieldWidth });
  doc.font(hindiFont)
    .fontSize(9)
    .fillColor('#111111')
    .text(compactValue(data.vehicleSummary, 48), rightX, 478, {
      width: rightFieldWidth,
      height: 25
    });

  doc.font(hindiFont)
    .fontSize(8)
    .fillColor('#555555')
    .text(labels.equipment, leftX, 507, { width: leftFieldWidth });
  doc.font(hindiFont)
    .fontSize(9)
    .fillColor('#111111')
    .text(compactValue(data.equipmentDetails, 110), leftX + 75, 507, {
      width: 460,
      height: 23
    });

  // One QR code per visitor
  drawQrSection(doc, data.qr, hindi);

  // English instructions
  const englishInstructions = [
    'Visitors must carry their original, valid government-issued photo ID proof.',
    'Visitors must present this gate pass and valid ID proof at the security gate.',
    'This pass is valid only for the specified date and time.',
    'Photography, videography and recording are prohibited without prior permission.',
    'Visitors must follow all security instructions and institutional rules.'
  ];

  // Hindi instructions
  const hindiInstructions = [
    'आगंतुकों को अपना मूल एवं वैध सरकारी फोटो पहचान पत्र साथ लाना अनिवार्य है।',
    'सुरक्षा द्वार पर यह गेट पास और वैध पहचान पत्र प्रस्तुत करें।',
    'यह पास केवल निर्धारित तिथि और समय के लिए मान्य है।',
    'पूर्व अनुमति के बिना फोटोग्राफी, वीडियोग्राफी और रिकॉर्डिंग प्रतिबंधित है।',
    'सभी सुरक्षा निर्देशों एवं संस्थान के नियमों का पालन करें।'
  ];

  // Instructions
  drawInstructions(
    doc,
    hindi ? hindiInstructions : englishInstructions,
    hindi ? 'महत्वपूर्ण निर्देश' : 'IMPORTANT INSTRUCTIONS'
  );

  // Footer
  doc.font(hindiFont)
    .fontSize(8)
    .fillColor('#555555')
    .text(
      hindi
        ? 'यह कंप्यूटर द्वारा जनरेट किया गया प्रवेश पत्र है।'
        : 'This is a computer-generated visitor gate pass.',
      36,
      810,
      {
        width: 523,
        align: 'center'
      }
    );
}

// Generate bilingual PDF
export function generatePassPdf(data) {
  return new Promise((resolve, reject) => {
    try {
      const liveImagePath = resolveLiveImagePath(data.liveImagePath);
      const passData = { ...data, liveImagePath };
      const doc = new PDFDocument({
        size: 'A4',
        margins: {
          top: 30,
          bottom: 0,
          left: 36,
          right: 36
        },
        autoFirstPage: false
      });

      const chunks = [];

      doc.on('data', chunk => chunks.push(chunk));

      doc.on('end', () => {
        resolve(Buffer.concat(chunks));
      });

      doc.on('error', reject);

      // English page
      doc.addPage();
      drawPassPage(doc, passData, false);

      // Hindi page
      doc.addPage();
      drawPassPage(doc, passData, true);

      doc.end();

    } catch (error) {
      reject(error);
    }
  });
}