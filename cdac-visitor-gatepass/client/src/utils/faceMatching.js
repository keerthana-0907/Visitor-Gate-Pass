const MODEL_URL = '/face-models';
const ADVISORY_DISTANCE_THRESHOLD = 0.6;

let faceapi;
let modelsReady;

async function loadModels() {
  if (!modelsReady) {
    modelsReady = import('@vladmandic/face-api')
      .then(async module => {
        faceapi = module;
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
      })
      .catch(error => {
        modelsReady = null;
        throw error;
      });
  }

  await modelsReady;
}

async function getSingleFaceDescriptor(file) {
  if (!file || !file.type.startsWith('image/')) {
    return null;
  }

  const image = new Image();
  const objectUrl = URL.createObjectURL(file);

  try {
    image.src = objectUrl;
    await image.decode();

    const detections = await faceapi
      .detectAllFaces(
        image,
        new faceapi.TinyFaceDetectorOptions({
          inputSize: 320,
          scoreThreshold: 0.5
        })
      )
      .withFaceLandmarks()
      .withFaceDescriptors();

    return detections.length === 1
      ? detections[0].descriptor
      : null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function compareDescriptors(label, first, second) {
  if (!first || !second) {
    return {
      label,
      outcome: 'inconclusive',
      message: 'A clear single face could not be detected in both images.'
    };
  }

  const distance = faceapi.euclideanDistance(first, second);

  return {
    label,
    outcome: distance <= ADVISORY_DISTANCE_THRESHOLD
      ? 'within-threshold'
      : 'outside-threshold'
  };
}

export async function compareVisitorFaces({
  passportPhoto,
  livePhoto,
  idProof
}) {
  await loadModels();

  const passportDescriptor = await getSingleFaceDescriptor(passportPhoto);
  const liveDescriptor = await getSingleFaceDescriptor(livePhoto);

  const comparisons = [
    compareDescriptors(
      'Passport photo and live photo',
      passportDescriptor,
      liveDescriptor
    )
  ];

  if (idProof?.type === 'application/pdf') {
    comparisons.push({
      label: 'ID portrait',
      outcome: 'manual-review',
      message: 'PDF ID documents require staff review.'
    });
  } else if (idProof) {
    const idDescriptor = await getSingleFaceDescriptor(idProof);

    comparisons.push(
      compareDescriptors(
        'ID portrait and live photo',
        idDescriptor,
        liveDescriptor
      ),
      compareDescriptors(
        'ID portrait and passport photo',
        idDescriptor,
        passportDescriptor
      )
    );
  } else {
    comparisons.push({
      label: 'ID portrait',
      outcome: 'manual-review',
      message: 'Upload an ID image to compare its portrait.'
    });
  }

  return {
    comparisons,
    reviewRequired: true
  };
}
