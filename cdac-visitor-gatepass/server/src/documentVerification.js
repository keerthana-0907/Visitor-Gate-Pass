import { createWorker } from 'tesseract.js';

let worker;

async function getOCRWorker() {
  if (!worker) {
    worker = await createWorker('eng');
  }
  return worker;
}

export async function verifyDocument(imagePath, documentType) {
  try {
    console.log('\n========== DOCUMENT VERIFICATION ==========');

    const ocr = await getOCRWorker();
    const result = await ocr.recognize(imagePath);

    console.log('OCR detected text:', result.data.text);
    console.log('OCR confidence:', result.data.confidence);

    const text = result.data.text
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

    console.log('Normalized OCR text:', text);

    let detectedType = 'UNKNOWN';

    // Aadhaar indicators
    const aadhaarKeywords = [
      'aadhaar',
      'aadhar',
      'uniqueidentificationauthority',
      'uidai',
      'governmentofindia'
    ];

    // Voter ID indicators
    const voterKeywords = [
      'electioncommissionofindia',
      'electorphotoidentitycard',
      'voteridentitycard',
      'epic'
    ];

    const aadhaarMatches = aadhaarKeywords.filter(
      keyword => text.includes(keyword)
    ).length;

    const voterMatches = voterKeywords.filter(
      keyword => text.includes(keyword)
    ).length;

    console.log('Aadhaar matches:', aadhaarMatches);
    console.log('Voter ID matches:', voterMatches);

    if (aadhaarMatches >= 1 && aadhaarMatches > voterMatches) {
      detectedType = 'AADHAAR';
    } else if (voterMatches >= 1 && voterMatches > aadhaarMatches) {
      detectedType = 'VOTER_ID';
    }

    console.log('Detected document:', detectedType);

    if (detectedType === 'UNKNOWN') {
      return {
        success: false,
        status: 'MANUAL_REVIEW',
        message: 'Document type could not be identified.'
      };
    }

    if (detectedType !== documentType) {
      return {
        success: false,
        status: 'REJECTED',
        message: 'Wrong document uploaded.'
      };
    }

    return {
      success: true,
      status: 'VERIFIED',
      message: 'Document type appears to match.',
      detectedType,
      confidence: result.data.confidence
    };

  } catch (error) {
    console.error('Document verification error:', error);

    return {
      success: false,
      status: 'MANUAL_REVIEW',
      message: 'Document verification failed.'
    };
  }
}