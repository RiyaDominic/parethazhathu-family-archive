/**
 * Print a deterministic, wholly fictional genealogy as SQL. Never invoked by
 * migrations or by db reset. Opt in by piping into a disposable local database.
 */
import {createHash} from 'node:crypto';
const count = Number(process.argv[2] ?? 2000);
if (!Number.isInteger(count) || count < 1 || count > 10000) {
  throw new Error('Choose between 1 and 10,000 synthetic people.');
}
function id(index) {
  const hex = createHash('sha256').update('development-fictional-genealogy:' + index).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16),
    'a' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}
console.log(`\\set ON_ERROR_STOP on
begin;
do $$ begin
  if current_setting('archive.allow_synthetic_data', true) is distinct from 'local-only' then
    raise exception 'Explicit local development opt-in required.';
  end if;
end $$;
insert into public.family_members(id, first_name, name_ml, status, is_root_ancestor) values`);
console.log(Array.from({length:count}, (_, i) =>
  `('${id(i)}','Synthetic person ${i + 1}','പരിശോധന ${i + 1}','HISTORICAL',${i === 0})`
).join(',\n') + ' on conflict (id) do nothing;');
if (count > 1) {
  console.log('insert into public.relationships(relationship_type,parent_id,child_id,parent_kind) values');
  const pairs = [];
  for (let i = 1; i < count; i++) {
    pairs.push(`('PARENT_CHILD','${id(Math.floor((i - 1) / 3))}','${id(i)}','UNKNOWN')`);
  }
  console.log(pairs.join(',\n') + ' on conflict do nothing;');
}
console.log('commit;');
