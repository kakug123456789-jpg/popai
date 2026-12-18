import { describe, expect, it } from 'vitest';
import { classifyContextText } from '../src/shared/utils/contextClassifier';

describe('classifyContextText', () => {
  it('detects error traces ahead of code snippets', () => {
    const trace = `TypeError: Cannot read properties of undefined (reading 'map')\n  at App (src/App.tsx:42:10)`;
    const res = classifyContextText(trace);
    expect(res.kind).toBe('error');
    expect(res.label).toBe('Error trace');
    expect(res.recommendedActions[0].id).toBe('fix-error');
  });

  it('detects Python code accurately', () => {
    const py = `def softmax(logits):\n    import numpy as np\n    return np.exp(logits)`;
    const res = classifyContextText(py);
    expect(res.kind).toBe('code');
    expect(res.languageHint).toBe('Python');
    expect(res.recommendedActions.some((a) => a.id === 'optimize')).toBe(true);
  });

  it('detects TypeScript code accurately', () => {
    const ts = `export interface User {\n  id: string;\n  name: string;\n}`;
    const res = classifyContextText(ts);
    expect(res.kind).toBe('code');
    expect(res.languageHint).toBe('TypeScript');
  });

  it('detects math and ML equations', () => {
    const math = `∇f(x) = ∑_{i=1}^n (y_i - ŷ_i) using gradient descent`;
    const res = classifyContextText(math);
    expect(res.kind).toBe('math');
    expect(res.label).toBe('Math');
    expect(res.recommendedActions[0].id).toBe('step-by-step');
  });

  it('falls back to prose for regular paragraphs', () => {
    const prose = 'Transformers rely on self-attention to weigh relationships between tokens in a sequence.';
    const res = classifyContextText(prose);
    expect(res.kind).toBe('prose');
    expect(res.recommendedActions[0].id).toBe('explain-simply');
  });
});
