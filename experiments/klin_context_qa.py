"""Local CPU contextual QA training. Only original synthetic facts; no customer data."""
import argparse, hashlib, json, os, re
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F

COLORS = ('red','blue','green','gold','white','black','pink','brown')
OBJECTS = ('cat','dog','bird','fox','frog','boat','kite','robot')
PLACES = ('park','garden','beach','school','forest','house','field','town')
QUESTIONS = ('what color is the object ?', 'what object is described ?', 'where is the object ?')
CONTEXT = 24

def corpus():
    train, test = [], []
    for c, color in enumerate(COLORS):
        for o, obj in enumerate(OBJECTS):
            for p, place in enumerate(PLACES):
                for q, question in enumerate(QUESTIONS):
                    prompt = f'the {color} {obj} is in the {place} . {question}'
                    answer = (color, obj, place)[q]
                    (test if (c + 2*o + 3*p) % 7 == 0 else train).append((prompt, answer))
    assert not set(train).intersection(test)
    return train, test

TRAIN, TEST = corpus()
TOKENS = ['<pad>','<bos>','<answer>','<eos>'] + sorted(set(' '.join(p+' '+a for p,a in TRAIN).split()))
IDS = {t:i for i,t in enumerate(TOKENS)}

def encode(prompt):
    tokens = prompt.lower().strip().split()
    if len(tokens) > CONTEXT-4 or any(t not in IDS or IDS[t]<4 for t in tokens):
        raise ValueError('Unsupported tokens or context')
    return [1]+[IDS[t] for t in tokens]+[2]

def batch(rows):
    xs, ys = [], []
    for prompt, answer in rows:
        prefix = encode(prompt)
        seq = prefix+[IDS[answer],3]
        target = [-100]*(len(prefix)-1)+[IDS[answer],3]
        xs.append(seq[:-1]+[0]*(CONTEXT-len(seq)+1))
        ys.append(target+[-100]*(CONTEXT-len(target)))
    return torch.tensor(xs), torch.tensor(ys)

class Brain(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = nn.Embedding(len(TOKENS),64)
        self.position = nn.Embedding(CONTEXT,64)
        self.blocks = nn.ModuleList([nn.TransformerEncoderLayer(64,4,128,dropout=0,batch_first=True,norm_first=True) for _ in range(2)])
        self.norm = nn.LayerNorm(64)
        self.head = nn.Linear(64,len(TOKENS))
    def forward(self, x):
        length=x.shape[1]
        h=self.embedding(x)+self.position(torch.arange(length,device=x.device))
        mask=torch.ones(length,length,dtype=torch.bool,device=x.device).triu(1)
        for block in self.blocks:
            h=block(h,src_mask=mask)
        return self.head(self.norm(h))

@torch.no_grad()
def evaluate(model, rows):
    model.eval(); total=correct=0; loss_sum=0.; tokens=0
    for start in range(0,len(rows),64):
        x,y=batch(rows[start:start+64]); logits=model(x)
        loss_sum+=F.cross_entropy(logits.flatten(0,1),y.flatten(),ignore_index=-100,reduction='sum').item()
        valid=y!=-100; tokens+=valid.sum().item()
        correct+=((logits.argmax(-1)==y)|~valid).all(1).sum().item(); total+=len(x)
    return {'examples':total,'exact_answer_and_eos':correct,'accuracy':correct/total,'loss':loss_sum/tokens}

def train(steps=350):
    if not 1<=steps<=800: raise ValueError('Steps must be 1–800')
    torch.set_num_threads(2); torch.manual_seed(2026); torch.use_deterministic_algorithms(True)
    model=Brain(); before=evaluate(model,TEST); optimizer=torch.optim.AdamW(model.parameters(),lr=.002)
    for step in range(steps):
        model.train(); indices=torch.randint(len(TRAIN),(32,)).tolist(); x,y=batch([TRAIN[i] for i in indices]); optimizer.zero_grad(set_to_none=True)
        loss=F.cross_entropy(model(x).flatten(0,1),y.flatten(),ignore_index=-100)
        if not torch.isfinite(loss): raise RuntimeError('Nonfinite loss')
        loss.backward(); nn.utils.clip_grad_norm_(model.parameters(),1.0); optimizer.step()
        if (step+1)%100==0: print(json.dumps({'step':step+1,'batch_loss':loss.item()}),flush=True)
    return model, {'parameters':sum(p.numel() for p in model.parameters()),'steps':steps,'training_examples':len(TRAIN),'holdout_examples':len(TEST),'before':before,'after':evaluate(model,TEST),'general_language_verified':False}

def identity():
    return hashlib.sha256(json.dumps([TOKENS,TRAIN,TEST]).encode()).hexdigest()

def save(model, metrics, path):
    with open(path,'xb') as out:
        os.fchmod(out.fileno(),0o600)
        torch.save({'schema':1,'corpus':identity(),'weights':model.state_dict(),'metrics':metrics},out)

def load(path):
    if not Path(path).is_file() or Path(path).stat().st_size>2_000_000: raise ValueError('Invalid checkpoint')
    payload=torch.load(path,map_location='cpu',weights_only=True)
    if payload['schema']!=1 or payload['corpus']!=identity(): raise ValueError('Checkpoint identity mismatch')
    model=Brain(); weights=payload['weights']; expected=model.state_dict()
    if set(weights)!=set(expected) or any(weights[k].shape!=expected[k].shape or weights[k].dtype!=expected[k].dtype or not torch.isfinite(weights[k]).all() for k in expected): raise ValueError('Invalid weights')
    model.load_state_dict(weights); model.eval(); return model

@torch.no_grad()
def answer(model,prompt):
    # Strict supported grammar: unknown general-language requests abstain.
    match=re.fullmatch(r'the (\w+) (\w+) is in the (\w+) \. (.+)',prompt.lower().strip())
    if not match or match[1] not in COLORS or match[2] not in OBJECTS or match[3] not in PLACES or match[4] not in QUESTIONS: return {'state':'unsupported'}
    ids=encode(prompt); predicted=int(model(torch.tensor([ids]))[0,-1].argmax()); ids.append(predicted)
    eos=int(model(torch.tensor([ids]))[0,-1].argmax())
    if predicted<4 or eos!=3: return {'state':'uncertain'}
    return {'state':'answered','text':TOKENS[predicted]}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('--checkpoint',required=True); parser.add_argument('--steps',type=int,default=350); parser.add_argument('--prompt'); args=parser.parse_args(); torch.set_num_threads(2)
    if args.prompt is not None: print(json.dumps(answer(load(args.checkpoint),args.prompt)))
    else:
        model,metrics=train(args.steps); save(model,metrics,args.checkpoint)
        assert evaluate(load(args.checkpoint),TEST)==metrics['after']
        print(json.dumps(metrics),flush=True)
