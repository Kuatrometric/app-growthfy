// sample: datos de ejemplo en la base (load_sample_data / remove_sample_data y la tabla sample_record). Misma interfaz que ./demo.js.
import { db, check } from '../../../ui/src/core.js';

export const realApi = {
  async records(tid) { return check(await db.from('sample_record').select('table_name, row_id').eq('tenant_id', tid).limit(2000)) || []; },
  async load() { return check(await db.rpc('load_sample_data')); },
  async remove(keepUsed = false) { return check(await db.rpc('remove_sample_data', { p_keep_used: keepUsed })); },
};
