import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { z } from 'zod';
import { identifiesBusiness, naturalRoute } from '../src/domain/business';
import { hasExplicitRoute } from '../src/domain/nlParser';
import { parseAdvisorQuestion } from '../src/domain/economics';
import { parseScenarioLocally, reconcileScenarioWithPrompt } from '../src/domain/nlParser';
import { MAX_TOTAL_PARCELS_WITH_VIRAL, projectedOrderCount } from '../src/domain/engine';
import { validateFacilityLayout } from '../src/domain/graphValidator';

const request = z.object({ task: z.enum(['workflow', 'intent']), prompt: z.string().trim().min(3).max(600) });
const intent = z.object({
  goal: z.enum(['onTime', 'cheapest', 'profit', 'fastest']),
  diagnosis: z.boolean(),
  noHire: z.boolean(),
  noEquipment: z.boolean(),
  keepCutoff: z.boolean(),
});
const label = z
  .string()
  .trim()
  .min(1)
  .max(36)
  .regex(/^[^,;:>→|\n]+$/);
const workflow = z.object({
  facility: label,
  steps: z.array(label).min(2).max(8),
  products: z.array(label).min(1).max(12),
});
function infer(task: 'workflow' | 'intent' | 'status', input = ''): Promise<unknown> {
  return new Promise((accept, reject) => {
    const proc = execFile(
      resolve('.device/domino'),
      [task],
      { timeout: 30000, maxBuffer: 64000 },
      (err, output) => {
        if (err) return reject(new Error('The on-device model is unavailable. Try the local builder.'));
        try {
          accept(JSON.parse(output));
        } catch {
          reject(new Error('Could not read this suggestion. Try again.'));
        }
      }
    );
    proc.stdin?.on('error', () => {});
    proc.stdin?.end(input);
  });
}
let readiness: Promise<boolean> | undefined;
let busy = false;
export async function deviceRequest(
  method: string | undefined,
  data: unknown,
  origin: string | undefined,
  host: string | undefined
) {
  const sameSite =
    origin && host && origin === 'http://' + host && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  if (method === 'GET') {
    readiness ??= infer('status').then(
      () => true,
      () => false
    );
    return { status: 200, body: { available: await readiness } };
  }
  if (!sameSite || method !== 'POST') return { status: 403, body: { error: 'Use the local V5 preview.' } };
  const parsed = request.safeParse(data);
  if (!parsed.success) return { status: 400, body: { error: 'Enter a short description.' } };
  if (busy)
    return { status: 429, body: { error: 'One model request is already running. Try again shortly.' } };
  busy = true;
  try {
    const { task, prompt } = parsed.data;
    const response = await infer(task, prompt);
    if (task === 'intent') {
      const clues = intent.parse(response);
      const local = parseAdvisorQuestion(prompt);
      const query = {
        ...local,
        goal: clues.goal,
        noHire: local.noHire || clues.noHire,
        noEquipment:
          local.noEquipment ||
          (clues.noEquipment &&
            /equipment|gear|units|capital|buy|rent|hardware|machin|printer|tools|asset|procure/i.test(
              prompt
            )),
        keepCutoff:
          local.keepCutoff ||
          (clues.keepCutoff &&
            /time|carrier|truck|pickup|delay|postpone|cutoff|change.*dispatch|depart|wait|deadline/i.test(
              prompt
            )),
      };
      return { status: 200, body: { mode: 'on-device', query, diagnosis: clues.diagnosis } };
    }
    const model = workflow.parse(response);
    const stages = [...new Set(model.steps)];
    if (stages.length < 2) throw new Error('Try a more detailed process description.');
    const chain = model.facility + ': ' + stages.join(' > ');
    const exact = identifiesBusiness(prompt) || hasExplicitRoute(prompt) || !!naturalRoute(prompt);
    const base = parseScenarioLocally(exact ? prompt : chain).config;
    base.layout.catalog = model.products;
    const result = reconcileScenarioWithPrompt(prompt, base, base, []);
    if (
      !validateFacilityLayout(result.config.layout).valid ||
      projectedOrderCount(result.config) > MAX_TOTAL_PARCELS_WITH_VIRAL
    )
      throw new Error('Reduce the shift size or simplify the workflow.');
    return {
      status: 200,
      body: {
        ...result,
        mode: 'on-device',
        notice: exact
          ? 'Kept your route and capacity constraints. Apple Intelligence proposed order names. Check staffing, equipment and timings.'
          : 'Apple Intelligence proposed the stations and products. Review staffing, times and equipment before launching.',
      },
    };
  } catch (e) {
    return {
      status: 422,
      body: {
        error:
          e instanceof Error && !(e instanceof z.ZodError)
            ? e.message
            : 'The suggested route was invalid. Try the local builder or use arrows.',
      },
    };
  } finally {
    busy = false;
  }
}
