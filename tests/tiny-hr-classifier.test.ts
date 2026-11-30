import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TinyHRClassifier } from '@/lib/classifier/tiny-hr-classifier';
import { POST as hrClassifierPOST } from '@/app/api/hr-classifier/route';
import { executeMcpToolCall } from '@/lib/mcp/mcp-tools-catalog';

describe('Tiny HR Classifier', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should verify the classifier engine module loads and exposes required methods', () => {
    expect(TinyHRClassifier).toBeDefined();
    expect(typeof TinyHRClassifier.getMatchScore).toBe('function');
    expect(typeof TinyHRClassifier.isModelInstalled).toBe('function');
    expect(typeof TinyHRClassifier.extractKeywords).toBe('function');
  });

  it('should calculate match score using mock pipeline', async () => {
    // Mock the pipeline to return regression probability
    TinyHRClassifier._setPipeline(async (input: string) => {
      expect(input).toContain('[SEP]');
      return [{ label: 'LABEL_0', score: 0.88 }];
    });

    const score = await TinyHRClassifier.getMatchScore(
      'Senior TypeScript and React Engineer',
      'Experienced full-stack engineer with React expertise'
    );

    expect(score).toBe(0.88);
    // Reset pipeline cache
    TinyHRClassifier._setPipeline(null);
  });

  it('should handle POST /api/hr-classifier with validation and match score output', async () => {
    TinyHRClassifier._setPipeline(async () => {
      return [{ label: 'LABEL_0', score: 0.92 }];
    });

    // 1. Missing fields should return 400
    const invalidReq = new Request('http://localhost:3000/api/hr-classifier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobDescription: 'Missing resume' }),
    });
    const invalidRes = await hrClassifierPOST(invalidReq);
    expect(invalidRes.status).toBe(400);

    // 2. Valid request returns 200 with matchScore
    const validReq = new Request('http://localhost:3000/api/hr-classifier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobDescription: 'Software Engineer with Next.js skills',
        resumeText: 'Full-stack developer proficient in Next.js, Node, and TypeScript',
      }),
    });
    const validRes = await hrClassifierPOST(validReq);
    expect(validRes.status).toBe(200);
    const body = await validRes.json();
    expect(body.success).toBe(true);
    expect(body.matchScore).toBe(0.92);
    expect(body.tier).toBe('local-onnx');

    TinyHRClassifier._setPipeline(null);
  });

  it('should execute calculate_resume_match_score MCP tool cleanly', async () => {
    const result = await executeMcpToolCall(
      'calculate_resume_match_score',
      {
        jobDescription: 'Robotics Software Engineer',
        resumeText: 'Experienced Robotics Developer with ROS2 and C++',
      },
      { userId: 'test-user-mcp' }
    );

    expect(result).toBeDefined();
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain('Match Score:');
  });
});
