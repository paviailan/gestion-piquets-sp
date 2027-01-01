type DemoAgent = {id:string;matricule:string|null;active:boolean};
export type DemoScenario = "complete"|"without_chiefs";

/** Only active agents from the explicitly seeded fictional matricules. */
export function selectDemoAgents<T extends DemoAgent>(agents:T[], scenario:DemoScenario):T[]{
  return agents.filter(agent=>{
    if(!agent.active||!agent.matricule)return false;
    const match=/^DEMO-(\d{3})$/.exec(agent.matricule);
    if(!match)return false;
    const n=Number(match[1]);
    return scenario==="complete" ? n>=1&&n<=30 : n>=9&&n<=20;
  }).sort((a,b)=>a.matricule!.localeCompare(b.matricule!));
}
