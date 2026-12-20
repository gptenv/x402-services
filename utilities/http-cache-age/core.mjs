function requireValue(ok, message) { if (!ok) throw new Error(message); }
const copy = x => JSON.parse(JSON.stringify(x));
export const services = {
  'http-cache-age': {
    title: 'HTTP Cache Age Calculator',
    description: 'Calculate current cache age and remaining freshness from HTTP timing and response headers.',
    example: { date: 1000, requestTime: 1010, responseTime: 1012, now: 1030, age: 5, maxAge: 60 },
    run(x) {
      for (const k of ['date','requestTime','responseTime','now','age','maxAge']) requireValue(Number.isFinite(x[k]), 'Expected numeric '+k);
      requireValue(x.requestTime <= x.responseTime && x.responseTime <= x.now && x.age >= 0 && x.maxAge >= 0, 'Invalid timing or duration');
      const apparentAge = Math.max(0,x.responseTime-x.date);
      const correctedAge = Math.max(apparentAge,x.age+x.responseTime-x.requestTime);
      const currentAge = correctedAge+x.now-x.responseTime;
      return {apparentAge,correctedAge,currentAge,remainingFreshness:Math.max(0,x.maxAge-currentAge),fresh:currentAge<x.maxAge};
    }
  },

};
