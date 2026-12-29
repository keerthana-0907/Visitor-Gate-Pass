import { verifyDocument } from './documentVerification.js';

const imagePath = process.argv[2];
const documentType = process.argv[3];

if (!imagePath || !documentType) {
  console.log(
    'Usage: node src/testDocumentVerification.js <image-path> <AADHAAR or VOTER_ID>'
  );
  process.exit(1);
}

const result = await verifyDocument(imagePath, documentType);

console.log('\nDocument Verification Result:');
console.log(result);

process.exit(0);