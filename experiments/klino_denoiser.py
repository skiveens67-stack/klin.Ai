"""CPU learned spatiotemporal denoiser on original synthetic moving shapes only."""
import argparse, json, os
from pathlib import Path
import torch
from torch import nn
import torch.nn.functional as F

FRAMES, SIZE = 4, 16

class Denoiser(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Conv3d(2,16,3,padding=1),nn.SiLU(),nn.Conv3d(16,16,3,padding=1),nn.SiLU(),nn.Conv3d(16,1,3,padding=1))
    def forward(self, noisy, sigma):
        return self.net(torch.cat([noisy,sigma.expand_as(noisy)],dim=1)).sigmoid()

def examples(count, seed):
    g=torch.Generator().manual_seed(seed)
    y,x=torch.meshgrid(torch.linspace(-1,1,SIZE),torch.linspace(-1,1,SIZE),indexing='ij')
    center=torch.rand(count,2,generator=g)*.8-.4
    velocity=torch.rand(count,2,generator=g)*.16-.08
    radius=torch.rand(count,1,1,1,generator=g)*.25+.22
    t=torch.arange(FRAMES).view(1,FRAMES,1,1)-1.5
    dx=x-center[:,0,None,None,None]-velocity[:,0,None,None,None]*t
    dy=y-center[:,1,None,None,None]-velocity[:,1,None,None,None]*t
    shape=torch.rand(count,1,1,1,generator=g)>.5
    dist=torch.where(shape,torch.sqrt(dx**2+dy**2),torch.maximum(dx.abs(),dy.abs()))
    target=(dist<radius).float().unsqueeze(1)*.8+.1
    sigma=(torch.rand(count,1,1,1,1,generator=g)*.6+.1)
    noisy=(target+torch.randn(target.shape,generator=g)*sigma).clamp(0,1)
    return noisy,sigma,target

@torch.no_grad()
def evaluate(model, seed=9077):
    model.eval(); noisy,sigma,target=examples(64,seed)
    pred=model(noisy,sigma)
    return {'sequences':len(target),'frames':len(target)*FRAMES,'noisy_mse':F.mse_loss(noisy,target).item(),'denoised_mse':F.mse_loss(pred,target).item()}

def train(steps=160):
    if not 1<=steps<=500: raise ValueError('Invalid steps')
    torch.set_num_threads(2); torch.manual_seed(2026); torch.use_deterministic_algorithms(True)
    model=Denoiser(); before=evaluate(model); optim=torch.optim.AdamW(model.parameters(),lr=.003)
    for i in range(steps):
        model.train(); noisy,sigma,target=examples(12,10000+i)
        optim.zero_grad(set_to_none=True); loss=F.mse_loss(model(noisy,sigma),target)
        if not torch.isfinite(loss): raise RuntimeError('Nonfinite loss')
        loss.backward(); nn.utils.clip_grad_norm_(model.parameters(),1.); optim.step()
        if (i+1)%40==0: print(json.dumps({'step':i+1,'loss':loss.item()}),flush=True)
    return model,{'parameters':sum(p.numel() for p in model.parameters()),'steps':steps,'training_sequences':12*steps,'before':before,'after':evaluate(model),'general_image_generation_verified':False}

def save(model, report, path):
    with open(path,'xb') as file:
        os.fchmod(file.fileno(),0o600); torch.save({'schema':1,'weights':model.state_dict(),'report':report},file)

def load(path):
    if not Path(path).is_file() or Path(path).stat().st_size>500000: raise ValueError('Invalid checkpoint')
    data=torch.load(path,map_location='cpu',weights_only=True); model=Denoiser(); expected=model.state_dict(); weights=data['weights']
    if data['schema']!=1 or set(weights)!=set(expected) or any(weights[k].shape!=expected[k].shape or weights[k].dtype!=expected[k].dtype or not torch.isfinite(weights[k]).all() for k in expected): raise ValueError('Invalid weights')
    model.load_state_dict(weights); model.eval(); return model

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('--checkpoint',required=True); parser.add_argument('--steps',type=int,default=160); parser.add_argument('--evaluate',action='store_true'); args=parser.parse_args(); torch.set_num_threads(2)
    if args.evaluate: print(json.dumps(evaluate(load(args.checkpoint))))
    else:
        model,report=train(args.steps); save(model,report,args.checkpoint); assert evaluate(load(args.checkpoint))==report['after']; print(json.dumps(report),flush=True)
