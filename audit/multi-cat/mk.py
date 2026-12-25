import json,sys
spec=json.loads(sys.argv[1]); spec['code']=open(sys.argv[2]).read(); print(json.dumps(spec))
