export class Metrics {
  steps=0; patches=0; bytes=0; receipts=0; retries=0; rejected=0; late=0; dropped=0
  private samples:number[]=[]
  private writes:number[]=[]
  measure(ms:number){this.samples[this.steps++%3600]=ms}
  written(ms:number){this.writes[this.receipts++%500]=ms}
  summary(data:number[]){
   const sorted=data.slice().sort((a,b)=>a-b)
   return [.50,.95,.99].map(q=>Number((sorted[Math.floor((sorted.length-1)*q)]||0).toFixed(3)))
  }
  report(rooms:number,players:number) {
    const [p50,p95,p99]=this.summary(this.samples),[db50,db95,db99]=this.summary(this.writes)
    return {rooms,players,steps:this.steps,patches:this.patches,bytes:this.bytes,settlements:this.receipts,settlement_retries:this.retries,rejected:this.rejected,late:this.late,dropped:this.dropped,tick_p50_ms:p50,tick_p95_ms:p95,tick_p99_ms:p99,write_p50_ms:db50,write_p95_ms:db95,write_p99_ms:db99,rss:process.memoryUsage().rss}
  }
}
export const metrics=new Metrics()

