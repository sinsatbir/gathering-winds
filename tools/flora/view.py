import cv2,numpy as np
for n,k in (('plants',.42),('sprays',.6)):
    c=cv2.imread(f'/tmp/fl/{n}.webp').astype(float); d=cv2.imread(f'/tmp/fl/{n}d.webp').astype(float); a=d[...,0:1]/255
    cv2.imwrite(f'/tmp/fl/{n[0]}.jpg',cv2.resize(c*a+np.array([150,120,90])*(1-a),None,fx=k,fy=k,interpolation=cv2.INTER_AREA))
