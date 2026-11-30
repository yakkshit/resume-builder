import { NextResponse } from 'next/server';
import { TinyHRClassifier } from '@/lib/classifier/tiny-hr-classifier';

export const runtime = 'nodejs'; // ONNX runtime requires Node.js environment, not Edge

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { jobDescription, resumeText } = body || {};

    if (!jobDescription || !resumeText) {
      return NextResponse.json(
        { error: 'Missing jobDescription or resumeText' },
        { status: 400 }
      );
    }

    // Run the local ONNX model
    const score = await TinyHRClassifier.getMatchScore(jobDescription, resumeText);

    return NextResponse.json({
      success: true,
      matchScore: score,
      tier: 'local-onnx', // Indicates this was free/local
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('[HR Classifier API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to run classifier', details: error?.message || String(error) },
      { status: 500 }
    );
  }
}
