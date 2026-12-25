# The frame of the Lapland map: 9 x 31 km, turned 19 degrees so that the chain of fells runs down the middle.
# "old" is the first map's metres (x = E - 379500, z = 7554000 - N); the village keeps its place on the ground
import numpy as np
TH=np.radians(19.0); C,S=np.cos(TH),np.sin(TH); VO=np.array([1720.0,1930.0]); VN=np.array([500.0,10000.0]); X0,Z0,W,H=-4500.0,-15500.0,9000,31000
def to_old(x,z): a,b=np.asarray(x)-VN[0],np.asarray(z)-VN[1]; return VO[0]+a*C+b*S, VO[1]-a*S+b*C
def to_new(x,z): a,b=np.asarray(x)-VO[0],np.asarray(z)-VO[1]; return VN[0]+a*C-b*S, VN[1]+a*S+b*C
