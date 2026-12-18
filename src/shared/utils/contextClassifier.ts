import type { QuickAction } from '@shared/types';

export type DetectedContextKind = 'error' | 'code' | 'math' | 'prose';

export interface ContextClassification {
  kind: DetectedContextKind;
  label: string;
  languageHint?: string;
  recommendedActions: QuickAction[];
}

const ERROR_PATTERNS: RegExp[] = [
  /\b(TypeError|ReferenceError|SyntaxError|RangeError|ValueError|KeyError|IndexError|AttributeError|ImportError|ModuleNotFoundError|NullPointerException|Exception|Traceback \(most recent call last\)|FATAL|ERR_[A-Z_]+|ENOENT|EACCES|EPERM|EADDRINUSE|403 Forbidden|401 Unauthorized|500 Internal Server Error|segmentation fault|panic:)\b/i,
  /^\s*at\s+[\w.$<>]+\s+\(.+:\d+:\d+\)/m,
  /\berror TS\d{4}:/i,
  /File ".*", line \d+/
];

const MATH_PATTERNS: RegExp[] = [
  /[∫∑∏√∂∇≈≠≤≥∞±λθμπσΔ∈∉∀∃⇒⇔]/,
  /\\(frac|int|sum|prod|sqrt|lim|alpha|beta|gamma|theta|lambda|partial|nabla|infty|matrix|begin\{)/,
  /\b(theorem|lemma|proof|eigenvalue|eigenvector|derivative|integral|gradient|probability|variance|bayes|matrix|determinant)\b/i
];

const CODE_SIGNALS: Array<{ lang: string; patterns: RegExp[] }> = [
  {
    lang: 'Python',
    patterns: [/\bdef\s+\w+\s*\(/, /\bclass\s+\w+.*:/, /\bimport\s+\w+(\s+as\s+\w+)?\s*$/m, /\bfrom\s+[\w.]+\s+import\b/, /elif\s+.*:/]
  },
  {
    lang: 'TypeScript',
    patterns: [/\binterface\s+\w+\s*\{/, /\btype\s+\w+\s*=/, /:\s*(string|number|boolean|unknown|void|Promise<)/, /\bexport\s+(const|function|class|interface|type)\b/]
  },
  {
    lang: 'JavaScript',
    patterns: [/\b(const|let|var)\s+\w+\s*=/, /=>\s*[\{(]/, /\bfunction\s+\w*\s*\(/, /console\.(log|error|warn)\(/, /\basync\s+function\b/]
  },
  {
    lang: 'C/C++',
    patterns: [/#include\s*[<"]/, /\bstd::/, /\bint\s+main\s*\(/, /\bprintf\s*\(/, /->\w+/]
  },
  {
    lang: 'Java',
    patterns: [/\bpublic\s+(static\s+)?(class|void|int|String)\b/, /System\.out\.println\(/, /\bprivate\s+final\b/]
  },
  {
    lang: 'SQL',
    patterns: [/\bSELECT\b[\s\S]+\bFROM\b/i, /\bINSERT\s+INTO\b/i, /\bCREATE\s+TABLE\b/i, /\bLEFT\s+JOIN\b/i]
  },
  {
    lang: 'Shell',
    patterns: [/^\s*(npm|pnpm|yarn|git|pip|python|node|curl|cd|ls|Get-|Set-)\s+/m]
  }
];

export const ACTIONS_BY_KIND: Record<DetectedContextKind, QuickAction[]> = {
  error: [
    {
      id: 'fix-error',
      label: 'Fix error',
      prompt: 'Diagnose the exact root cause of this error and give me the cleanest fix with code.'
    },
    {
      id: 'explain-simply',
      label: 'Why it happened',
      prompt: 'Explain in plain, beginner-friendly language why this error happened and how to avoid it next time.'
    },
    {
      id: 'check-edge-cases',
      label: 'Checklist',
      prompt: 'Give a short debugging checklist to verify this error is fully resolved.'
    }
  ],
  code: [
    {
      id: 'explain-code',
      label: 'Explain code',
      prompt: 'Walk through how this code works step by step, highlighting the key logic and any subtle details.'
    },
    {
      id: 'debug',
      label: 'Find bugs',
      prompt: 'Review this code for bugs, edge cases, or performance issues and suggest concrete fixes.'
    },
    {
      id: 'optimize',
      label: 'Optimize',
      prompt: 'Suggest a cleaner or faster version of this code and explain the time/space complexity trade-offs.'
    },
    {
      id: 'examples',
      label: 'Add example',
      prompt: 'Show a concise example demonstrating how to use and test this code.'
    }
  ],
  math: [
    {
      id: 'step-by-step',
      label: 'Step-by-step',
      prompt: 'Explain this formula or math problem step by step, defining every symbol clearly.'
    },
    {
      id: 'explain-simply',
      label: 'Intuition',
      prompt: 'Give the intuition behind this mathematical concept using an everyday analogy.'
    },
    {
      id: 'examples',
      label: 'Worked example',
      prompt: 'Work through a concrete numeric example using this formula.'
    }
  ],
  prose: [
    {
      id: 'explain-simply',
      label: 'Explain simply',
      prompt: 'Explain the provided content in simple, beginner-friendly language.'
    },
    {
      id: 'explain-technically',
      label: 'Explain technically',
      prompt: 'Provide a clear, precise technical explanation of the provided content.'
    },
    {
      id: 'summarize',
      label: 'Summarize',
      prompt: 'Summarize the key points clearly as concise bullet points.'
    },
    {
      id: 'examples',
      label: 'Give examples',
      prompt: 'Give 2–3 concrete, practical examples illustrating this concept.'
    },
    {
      id: 'translate',
      label: 'Translate',
      prompt: 'Translate the provided content into clear, natural English (or explain key terms if already English).'
    }
  ]
};

export const FOLLOW_UP_SUGGESTIONS: Record<DetectedContextKind, string[]> = {
  error: ['Show a minimal fix', 'How do I prevent this?', 'Check other edge cases'],
  code: ['What is the time complexity?', 'Write unit tests for this', 'Simplify this further'],
  math: ['Show a numeric example', 'Explain the intuition', 'Where is this used in ML/CS?'],
  prose: ['Give a real-world analogy', 'Quiz me on this', 'Summarize in 3 bullets']
};

/**
 * Classifies context text locally (instant, zero API cost) so PopAI can label
 * what was captured, suggest the sharpest quick actions, and enrich AI prompts.
 */
export function classifyContextText(text: string): ContextClassification {
  const sample = text.trim();
  if (!sample) {
    return {
      kind: 'prose',
      label: 'Text',
      recommendedActions: ACTIONS_BY_KIND.prose
    };
  }

  // 1. Error / stack trace wins first because error traces often contain code snippets.
  if (ERROR_PATTERNS.some((re) => re.test(sample))) {
    return {
      kind: 'error',
      label: 'Error trace',
      recommendedActions: ACTIONS_BY_KIND.error
    };
  }

  // 2. Check for programming language signals & code punctuation density.
  for (const entry of CODE_SIGNALS) {
    const matches = entry.patterns.filter((re) => re.test(sample)).length;
    if (matches >= 1) {
      // Avoid false-positive "Shell" on plain prose starting with a common word.
      if (entry.lang === 'Shell' && sample.split('\n').length > 3 && !/[|;&$`]/.test(sample)) {
        continue;
      }
      if (entry.lang === 'JavaScript' && matches === 1 && !/[{}();=>]/.test(sample)) {
        continue;
      }
      return {
        kind: 'code',
        label: entry.lang,
        languageHint: entry.lang,
        recommendedActions: ACTIONS_BY_KIND.code
      };
    }
  }

  // 3. Math / ML equation detection (checked BEFORE generic symbol density so ∑_{i=1}(x) isn't misread as code).
  if (MATH_PATTERNS.some((re) => re.test(sample))) {
    return {
      kind: 'math',
      label: 'Math',
      recommendedActions: ACTIONS_BY_KIND.math
    };
  }

  // 4. Fallback code heuristic: heavy symbol/brace density over code-like lines.
  const symbolMatches = sample.match(/[{}();=<>[\]]/g)?.length ?? 0;
  if (symbolMatches >= 6 && symbolMatches / Math.max(sample.length, 1) > 0.045) {
    return {
      kind: 'code',
      label: 'Code',
      recommendedActions: ACTIONS_BY_KIND.code
    };
  }

  return {
    kind: 'prose',
    label: 'Text',
    recommendedActions: ACTIONS_BY_KIND.prose
  };
}
