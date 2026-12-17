"""Synthetic local-only compatibility checks. No real sessions required."""
import json, sqlite3, tempfile, subprocess, pathlib, time, datetime, os, uuid
P=pathlib.Path
pkg=P(__file__).resolve().parents[2]
wrapper=pkg/'bin/codex-insights.js'
print('Version',json.loads((pkg/'package.json').read_text())['version'])
with tempfile.TemporaryDirectory() as work:
 d=P(work); home=d/'fixture';home.mkdir();os.environ['CODEX_HOME']=str(home)
 db=sqlite3.connect(home/'state_5.sqlite')
 db.execute('create table threads(id, rollout_path, created_at, updated_at, source, model_provider, cwd,title, tokens_used, archived, git_branch, cli_version,first_user_message, model, reasoning_effort, agent_role, agent_nickname, agent_path)')
 start=int(time.time())-600
 ids=[str(uuid.uuid4()) for _ in range(4)]
 def write(i,modern=False):
  def event(t,kind,**p): return dict(timestamp=datetime.datetime.fromtimestamp(start+t,datetime.timezone.utc).isoformat(),type=kind,payload=p)
  events=[]
  if i!=2:
   for t in (0,75):
    if modern:events.append(event(t,'event_msg',type='item_completed',item=dict(type='UserMessage',content=[dict(type='text',text='Check a sample '+str(t))])))
    else:events.append(event(t,'event_msg',type='user_message',message='Check a sample '+str(t)))
  else:events.append(event(0,'response_item',type='function_call',name='exec_command',arguments='{}',call_id='sample'))
  events.append(event(110,'response_item',type='message',role='assistant',content=[dict(type='output_text',text='Finished local sample.')]))
  u=dict(input_tokens=90,cached_input_tokens=60,output_tokens=10,reasoning_output_tokens=5,total_tokens=100)
  events.append(event(115,'token_usage_record',thread_id=ids[i],response_id=ids[i],usage=u,thread_token_usage=u))
  if i!=3:events.append(event(120,'event_msg',type='token_count',info=dict(total_token_usage=u,last_token_usage=u)))
  path=home/(str(i)+'.jsonl')
  path.write_text(''.join(json.dumps(x)+'\n' for x in events))
  return str(path)
 for i in range(4):
  source=json.dumps({'subagent':{'thread_spawn':{'parent_thread_id':ids[0]}}}) if i==2 else 'cli'
  db.execute('insert into threads values ('+','.join('?'*18)+')',(ids[i],write(i,i==1),start,start+120,source,'openai',str(d/'demo'),'Sample',0 if i==3 else 100,0,'main','1','' if i==2 else 'Sample','sample','medium','worker' if i==2 else None,None,None))
 db.commit();db.close()
 base=['node',str(wrapper),'--local-only','--no-open','--data-source','legacy',
       '--codex-home',str(home),'--cache-dir',str(d/'cache'),'--out-dir',str(d/'report')]
 def run(*args):
  result=subprocess.run(base+['--days','0',*args],check=True,capture_output=True,text=True)
  data=json.loads((d/'report/report.json').read_text())
  assert 'Conversation sample' in result.stdout and 'Conversation sample' in (d/'report/report.html').read_text()
  return data
 include=['--include-subagents']
 report=run(*include,'--reanalyze','--breakdown','direction')
 c=report['metadata']['coverage']
 assert (c['discovered'],c['analyzed'],c['conversations'])==(4,4,3),c
 totals=report['summary']
 assert [totals[k] for k in ['totalTokens','totalCachedInputTokens','totalUncachedInputTokens',
         'totalOutputTokens','totalReasoningOutputTokens','totalUserMessages']]==[400,240,120,40,20,6],totals
 u=report['usageBreakdown']
 assert (u['primary'],u['delegated'],u['orphans'])==(300,100,0),u
 assert u['directions']==[dict(label='validation',tokens=300),dict(label='unattributed',tokens=100)]
 print('4 sessions, 3 conversations, 400 tokens, 6 real messages')
 assert run()['summary']['totalTokens']==300
 assert run(*include)['metadata']['coverage']['reused']==4
 target=home/'1.jsonl'
 before=target.stat()
 target.write_text(target.read_text().replace('Check a sample','Check a change'))
 os.utime(target,ns=(before.st_atime_ns,before.st_mtime_ns))
 assert target.stat().st_size==before.st_size
 changed=run(*include)
 assert changed['metadata']['coverage']['reused']==3
 assert 'Check a change' in json.dumps(changed['threads'])
 write(1,False)
 forced=run(*include,'--reanalyze')
 assert forced['metadata']['coverage']['reused']==0 and 'Check a change' not in json.dumps(forced)
 assert forced['summary']['totalTokens']==400
 assert run(*include,'--project-root',str(d/'demo'),'--exclude-unrelated','--reconcile-tokens')['summary']['totalTokens']==400
 empty=run(*include,'--project-root',str(d/'dem'))
 assert empty['metadata']['coverage']['warnings'] and empty['summary']['totalTokens']==0
 for command in ('doctor','compare'):
  raw=subprocess.check_output([base[0],base[1],command,*base[3:],*include,'--stdout-json','--days','30'],text=True)
  diag=json.loads(raw)
  assert diag['usage']['delegated']==100
  if command=='compare':assert diag['comparison']==dict(days=30,current=400,previous=0)
 print('Default, warm, same-size edit, forced, scope, empty, doctor and compare passed')
