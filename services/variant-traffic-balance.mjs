import { z } from 'zod';

export default {
  slug: "variant-traffic-balance",
  name: "Variant Traffic Balance",
  category: "Experiment operations",
  description: "Compare observed A/B assignment counts to a planned ratio and flag large standardized deviations before interpreting an experiment.",
  schema: z.object({a:z.number().int().nonnegative().max(1e9),b:z.number().int().nonnegative().max(1e9),a_basis_points:z.number().int().min(1).max(9999),alert_z:z.number().min(1).max(10)}).strict(),
  example: {"a":600,"b":400,"a_basis_points":5000,"alert_z":3},
  expected: {"observations":1000,"expected_a":500,"z_score":6.3246,"signal":"review"},
  run({a,b,a_basis_points,alert_z}) {
  const observations=a+b, ratio=a_basis_points/10000,expected_a=observations*ratio;
  if(expected_a<5 || observations-expected_a<5) return {observations,expected_a,z_score:null,signal:'insufficient_expected_counts'};
  const z=(a-expected_a)/Math.sqrt(observations*ratio*(1-ratio));
  return {observations,expected_a,z_score:Number(z.toFixed(4)),signal:Math.abs(z)>=alert_z?'review':'within_threshold'};
},
};
