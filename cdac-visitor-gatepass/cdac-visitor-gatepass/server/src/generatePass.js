
import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// ES Module directory configuration
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// File paths
const logoPath = path.join(__dirname, '../assets/cdac-logo.png');

const fontPath = path.join(
  __dirname,
  '../fonts/NotoSansDevanagari-Regular.ttf'
);

// Check whether required files exist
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

// Convert QR data URL into buffer
function qrBuffer(dataUrl) {
  if (!dataUrl) {
    throw new Error('One or more QR codes are missing.');
  }

  return Buffer.from(
    dataUrl.replace(/^data:image\/png;base64,/, ''),
    'base64'
  );
}

// Draw visitor information fields
function drawField(doc, label, value, x, y, width, hindi = false) {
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
  const boxY = 660;
  const boxWidth = 523;
  const boxHeight = 145;

  doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 8)
    .lineWidth(1)
    .strokeColor('#777777')
    .stroke();

  doc.font(hindiFont)
    .fontSize(11)
    .fillColor('#111111')
    .text(title, boxX + 12, boxY + 10);

  let y = boxY + 33;

  instructions.forEach((instruction, index) => {
    doc.font(hindiFont)
      .fontSize(8.5)
      .fillColor('#222222')
      .text(`${index + 1}. ${instruction}`, boxX + 12, y, {
        width: boxWidth - 24,
        height: 23
      });

    y += 22;
  });
}

// Draw three QR codes
function drawQrSection(doc, qrs, hindi = false) {
  const startX = 62;
  const qrY = 510;
  const qrSize = 125;
  const gap = 44;

  const items = [
    {
      label: hindi ? 'प्रवेश (IN)' : 'ENTRY (IN)',
      data: qrs.in
    },
    {
      label: hindi ? 'निकास (OUT)' : 'EXIT (OUT)',
      data: qrs.out
    },
    {
      label: hindi ? 'विवरण देखें' : 'VIEW DETAILS',
      data: qrs.details
    }
  ];

  items.forEach((item, index) => {
    const x = startX + index * (qrSize + gap);

    doc.image(qrBuffer(item.data), x, qrY, {
      fit: [qrSize, qrSize]
    });

    doc.font(hindiFont)
      .fontSize(10)
      .fillColor('#111111')
      .text(item.label, x - 5, qrY + qrSize + 9, {
        width: qrSize + 10,
        align: 'center'
      });
  });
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
        time: 'बैठक का समय',
        from: 'से मान्य',
        to: 'तक मान्य'
      }
    : {
        app: 'Application Number',
        visitor: 'Visitor Name',
        mobile: 'Mobile Number',
        agency: 'Agency / Company Name',
        employee: 'Employee / Officer Name',
        department: 'Department',
        purpose: 'Meeting Details / Purpose',
        date: 'Meeting Date',
        time: 'Meeting Time',
        from: 'Valid From',
        to: 'Valid To'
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
  const fieldWidth = 235;

  drawField(doc, labels.visitor, data.visitorName, leftX, 195, fieldWidth);
  drawField(doc, labels.mobile, data.mobile, rightX, 195, fieldWidth);

  drawField(doc, labels.agency, data.agencyName, leftX, 250, fieldWidth);
  drawField(doc, labels.employee, data.employeeName, rightX, 250, fieldWidth);

  drawField(doc, labels.department, data.departmentName, leftX, 305, fieldWidth);
  drawField(doc, labels.purpose, data.purpose, rightX, 305, fieldWidth);

  drawField(doc, labels.date, data.visitDate, leftX, 365, fieldWidth);
  drawField(doc, labels.time, data.visitTime, rightX, 365, fieldWidth);

  // Validity
  doc.roundedRect(36, 405, 523, 1, 0).stroke();

  drawField(doc, labels.from, data.validFrom, leftX, 410, fieldWidth);
  drawField(doc, labels.to, data.validTo, rightX, 410, fieldWidth);

  // QR codes
  drawQrSection(doc, data.qrs, hindi);

  // English instructions
  const englishInstructions = [
    'Visitors must carry their original, valid government-issued photo ID proof (Aadhaar Card, PAN Card, Voter ID, Driving Licence, etc.).',
    'Visitors must present this gate pass and valid ID proof at the security gate.',
    'This pass is valid only for the specified date and time.',
    'Photography, videography and recording are prohibited without prior permission.',
    'Visitors must follow all security instructions and institutional rules.'
  ];

  // Hindi instructions
  const hindiInstructions = [
    'आगंतुकों को अपना मूल एवं वैध सरकारी फोटो पहचान पत्र (आधार कार्ड, पैन कार्ड, मतदाता पहचान पत्र, ड्राइविंग लाइसेंस आदि) साथ लाना अनिवार्य है।',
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
      { width: 523, align: 'center' }
    );
}

// Generate bilingual PDF
export function generatePassPdf(data) {
  return new Promise((resolve, reject) => {
    try {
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
      drawPassPage(doc, data, false);

      // Hindi page
      doc.addPage();
      drawPassPage(doc, data, true);

      doc.end();

    } catch (error) {
      reject(error);
    }
  });
}
