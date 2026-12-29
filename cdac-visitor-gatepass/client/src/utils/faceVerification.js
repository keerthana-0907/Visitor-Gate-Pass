import {
  FaceDetector,
  FilesetResolver
} from '@mediapipe/tasks-vision';

let faceDetector = null;

async function getFaceDetector() {
  if (faceDetector) {
    return faceDetector;
  }

  const vision = await FilesetResolver.forVisionTasks(
    '/mediapipe/wasm'
  );

  faceDetector = await FaceDetector.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: '/models/face_detector.tflite',
      delegate: 'CPU'
    },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.5
  });

  return faceDetector;
}

export async function verifyFace(imageFile) {
  try {
    if (!imageFile) {
      return {
        success: false,
        status: 'REJECTED',
        message: 'Please provide an image.'
      };
    }

    const imageBitmap = await createImageBitmap(imageFile);

    if (imageBitmap.width < 200 || imageBitmap.height < 200) {
      imageBitmap.close();

      return {
        success: false,
        status: 'REJECTED',
        message: 'Image resolution is too low. Please upload a clearer image.'
      };
    }

    const detector = await getFaceDetector();
    const result = detector.detect(imageBitmap);
    imageBitmap.close();

    const detections = result.detections || [];

    if (detections.length === 0) {
      return {
        success: false,
        status: 'REJECTED',
        message: 'No human face detected. Please upload a photograph containing your face.'
      };
    }

    if (detections.length > 1) {
      return {
        success: false,
        status: 'REJECTED',
        message: 'Multiple faces detected. Please upload an image containing only one person.'
      };
    }

    const confidence =
      detections[0].categories?.[0]?.score || 0;

    if (confidence < 0.5) {
      return {
        success: false,
        status: 'REJECTED',
        message: 'Face detection confidence is low. Please upload a clearer photograph.'
      };
    }

    return {
      success: true,
      status: 'VERIFIED',
      message: 'One human face detected successfully.',
      confidence: Number(confidence.toFixed(3))
    };
  } catch (error) {
    console.error('Face verification error:', error);

    return {
      success: false,
      status: 'MANUAL_REVIEW',
      message: 'Face detection could not be completed.'
    };
  }
}
