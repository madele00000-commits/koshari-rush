extends Node3D

const INGREDIENTS := [
 {"id":"rice","ar":"أرز","en":"Rice","color":Color8(245,240,225)},
 {"id":"lentils","ar":"عدس","en":"Lentils","color":Color8(139,94,52)},
 {"id":"pasta","ar":"مكرونة","en":"Macaroni","color":Color8(240,210,100)},
 {"id":"chickpeas","ar":"حمص","en":"Chickpeas","color":Color8(217,179,128)},
 {"id":"sauce","ar":"صلصة","en":"Tomato sauce","color":Color8(192,57,43)},
 {"id":"onions","ar":"بصل مقرمش","en":"Crispy onions","color":Color8(232,163,61)},
 {"id":"garlic","ar":"دقة ثوم","en":"Garlic dakka","color":Color8(239,230,200)},
 {"id":"shatta","ar":"شطة","en":"Shatta","color":Color8(231,29,54)}
]
const NAMES := ["Layla","Omar","Mona","Karim","Salma","Hassan","Nour","Zein"]
const AR_NAMES := ["ليلى","عمر","منى","كريم","سلمى","حسن","نور","زين"]
const DAY_LENGTH := 75.0

var cairo_font: FontFile = preload("res://Cairo.ttf")
var snd_scoop: AudioStream = preload("res://sfx/scoop.wav")
var snd_success: AudioStream = preload("res://sfx/success.wav")
var snd_error: AudioStream = preload("res://sfx/error.wav")
var snd_bell: AudioStream = preload("res://sfx/bell.wav")
var snd_street: AudioStream = preload("res://sfx/street.wav")
var rng := RandomNumberGenerator.new()
var running := false
var started := false
var score := 0
var day := 1
var lives := 3
var served := 0
var quota := 6
var combo := 0
var elapsed := 0.0
var spawn_timer := 0.0
var steam_timer := 0.0
var rush_warned := false
var rush_until := 0.0
var cam_yaw := 0.0
var cam_pitch := 0.0
var cam_zoom := 1.0
var selected := 0
var bowl: Array = []
var customers: Array = []
var cars: Array = []
var walkers: Array = []
var steam: Array = []
var bowl_visuals: Array = []
var selection_ring: MeshInstance3D
var camera: Camera3D
var ui := {}
var order_labels: Array = []
var last_order_hash := ""

func c(hex:String) -> Color:
 return Color.html(hex)

func mat(color:Color, rough:=0.55, metallic:=0.0, emission:=Color(0,0,0), energy:=0.0) -> StandardMaterial3D:
 var m := StandardMaterial3D.new()
 m.albedo_color = color
 m.roughness = rough
 m.metallic = metallic
 if energy > 0.0:
  m.emission_enabled = true
  m.emission = emission
  m.emission_energy_multiplier = energy
 return m

func box(parent:Node, size:Vector3, material:Material, pos:Vector3) -> MeshInstance3D:
 var mesh := BoxMesh.new(); mesh.size = size
 var n := MeshInstance3D.new(); n.mesh = mesh; n.material_override = material; n.position = pos
 parent.add_child(n); return n

func cyl(parent:Node, radius:float, height:float, material:Material, pos:Vector3, sides:=24) -> MeshInstance3D:
 var mesh := CylinderMesh.new(); mesh.top_radius=radius; mesh.bottom_radius=radius; mesh.height=height; mesh.radial_segments=sides
 var n := MeshInstance3D.new(); n.mesh=mesh; n.material_override=material; n.position=pos
 parent.add_child(n); return n

func sphere(parent:Node, radius:float, material:Material, pos:Vector3) -> MeshInstance3D:
 var mesh := SphereMesh.new(); mesh.radius=radius; mesh.height=radius*2.0; mesh.radial_segments=24; mesh.rings=12
 var n := MeshInstance3D.new(); n.mesh=mesh; n.material_override=material; n.position=pos
 parent.add_child(n); return n

func label3d(parent:Node, text:String, pos:Vector3, size:=96, color:=Color.WHITE) -> Label3D:
 var l := Label3D.new(); l.text=text; l.position=pos; l.font=cairo_font; l.font_size=size; l.modulate=color; l.outline_size=12; l.outline_modulate=Color(0,0,0,.75); l.billboard=BaseMaterial3D.BILLBOARD_ENABLED
 parent.add_child(l); return l

func _ready() -> void:
 rng.randomize()
 build_world()
 build_ui()
 set_process(true)

func build_world() -> void:
 var env_node := WorldEnvironment.new()
 var env := Environment.new()
 env.background_mode = Environment.BG_COLOR
 env.background_color = c("#050914")
 env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
 env.ambient_light_color = c("#33446d")
 env.ambient_light_energy = 0.75
 env.fog_enabled = true
 env.fog_light_color = c("#18213a")
 env.fog_density = 0.035
 env.glow_enabled = true
 env.glow_intensity = 0.7
 env.glow_strength = 0.9
 env_node.environment = env
 add_child(env_node)

 camera = Camera3D.new(); camera.position=Vector3(0,5.4,12.8); camera.fov=55; add_child(camera); camera.look_at(Vector3(0,1.25,0),Vector3.UP); camera.current=true
 var sun := DirectionalLight3D.new(); sun.light_color=c("#8fb4ff"); sun.light_energy=0.85; sun.rotation_degrees=Vector3(-52,-28,0); sun.shadow_enabled=true; add_child(sun)
 var warm := OmniLight3D.new(); warm.position=Vector3(0,3.1,.2); warm.light_color=c("#ffb45f"); warm.light_energy=5.5; warm.omni_range=8.0; add_child(warm)
 var cyan := OmniLight3D.new(); cyan.position=Vector3(-7,4,-2); cyan.light_color=c("#22e6ff"); cyan.light_energy=2.4; cyan.omni_range=10; add_child(cyan)
 var magenta := OmniLight3D.new(); magenta.position=Vector3(7,4,-1); magenta.light_color=c("#ff2f95"); magenta.light_energy=2.0; magenta.omni_range=10; add_child(magenta)

 box(self,Vector3(34,.12,25),mat(c("#111827"),.9),Vector3(0,-.08,0))
 box(self,Vector3(34,.04,5.8),mat(c("#080b12"),.72),Vector3(0,.01,-3.9))
 for x in range(-15,16,5): box(self,Vector3(2.4,.025,.09),mat(c("#ffd76a"),.4,0,c("#ffd76a"),.8),Vector3(x,.04,-3.9))
 for i in range(8):
  var rc:Color=[c("#22e6ff"),c("#ff2f95"),c("#ffd166")][i%3]
  var rm := mat(Color(rc.r,rc.g,rc.b,.12),.18,.45,rc,.28); rm.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
  box(self,Vector3(1.8,.018,3.8),rm,Vector3(-12+i*3.4,.045,-3.85))

 build_buildings()
 build_cart()
 build_street_life()

 selection_ring = MeshInstance3D.new()
 var torus := TorusMesh.new(); torus.inner_radius=.41; torus.outer_radius=.49; torus.rings=48; torus.ring_segments=10
 selection_ring.mesh=torus; selection_ring.material_override=mat(c("#35f4ff"),.25,0,c("#35f4ff"),1.8); selection_ring.rotation_degrees.x=90; selection_ring.position.y=.05; selection_ring.visible=false; add_child(selection_ring)

func build_buildings() -> void:
 for side in [-1,1]:
  for i in range(7):
   var x: float = -15 + i*5.0 + side*rng.randf_range(-.4,.4)
   if side==1 and i in [2,3,4]: continue
   var z: float = -8.6 if side==-1 else 7.4
   var h := rng.randf_range(5.5,10.5) if side==-1 else rng.randf_range(2.1,3.4)
   var facade:Color = [c("#182036"),c("#20233a"),c("#261b34"),c("#142531")][i%4]
   box(self,Vector3(4.2,h,1.25),mat(facade,.85),Vector3(x,h/2,z))
   for row in range(2,int(h),2):
    for col in [-1,0,1]:
     if rng.randf()>.35:
      var wc:Color = [c("#38d6ff"),c("#ff5ca8"),c("#ffd166")][rng.randi_range(0,2)]
      box(self,Vector3(.55,.8,.04),mat(wc,.4,0,wc,1.1),Vector3(x+col*1.1,row,z+(0.66 if side==-1 else -0.66)))
 var signmat := mat(c("#ffd35f"),.32,0,c("#ffb000"),2.8)
 box(self,Vector3(7.2,1.35,.12),mat(c("#170c08"),.6),Vector3(0,4.45,.55))
 box(self,Vector3(6.9,1.12,.14),signmat,Vector3(0,4.45,.62))
 label3d(self,"كشري التحرير",Vector3(0,4.52,.83),118,c("#fff1b8"))
 label3d(self,"KOSHARI RUSH 3D",Vector3(0,4.03,.84),42,c("#6ff4ff"))
 label3d(self,"مكرونة • عدس • حمص",Vector3(-7.5,3.2,-7.85),54,c("#ffd166"))
 label3d(self,"CAIRO STREET",Vector3(8.2,4.1,-7.85),48,c("#35f4ff"))

func build_cart() -> void:
 var cart := Node3D.new(); cart.name="Cart"; add_child(cart)
 box(cart,Vector3(6.4,1.15,2.2),mat(c("#641b2d"),.65),Vector3(0,.75,0))
 box(cart,Vector3(6.7,.22,2.45),mat(c("#3a1820"),.45,.15),Vector3(0,1.44,0))
 box(cart,Vector3(6.9,.12,2.55),mat(c("#16131b"),.5,.25),Vector3(0,1.61,0))
 for x in [-3.2,3.2]: cyl(cart,.045,2.85,mat(c("#cbd5e1"),.28,.65),Vector3(x,2.75,.75),12)
 for i in range(10):
  var stripe := box(cart,Vector3(.7,.12,2.65),mat(c("#d7193f") if i%2==0 else c("#ffd166"),.7),Vector3(-3.15+i*.7,3.38,.0))
  stripe.rotation_degrees.x=-7
 for i in range(9):
  var bc:Color=c("#ffd166") if i%2==0 else c("#35f4ff")
  sphere(cart,.055,mat(bc,.25,0,bc,2.2),Vector3(-3.0+i*.75,3.06,1.05))
 for i in range(8):
  var ing:Dictionary=INGREDIENTS[i]
  var x: float = -2.8 + (i%4)*1.85
  var z: float = -.55 + floor(i/4)*.9
  cyl(cart,.48,.42,mat(c("#252832"),.35,.45),Vector3(x,1.86,z),32)
  cyl(cart,.42,.06,mat(ing.color,.42,0,ing.color,.18),Vector3(x,2.08,z),32)
  label3d(cart,ing.ar,Vector3(x,2.35,z),36,Color.WHITE)
 var plate := cyl(cart,.72,.1,mat(c("#f2e5ca"),.38,.05),Vector3(0,1.83,0),48); plate.scale.z=.78
 var bell := sphere(cart,.2,mat(c("#f8c748"),.18,.78,c("#ffb000"),.35),Vector3(3.0,1.9,.55)); bell.scale.y=.58
 var vendor := make_person(Color8(28,145,120),Color8(44,69,128)); vendor.position=Vector3(0,0,-1.55); vendor.rotation_degrees.y=180; cart.add_child(vendor)

func make_person(shirt:Color,pants:Color) -> Node3D:
 var p := Node3D.new()
 var skin := mat(c("#b77b52"),.72)
 cyl(p,.28,.9,mat(shirt,.78),Vector3(0,.95,0),20)
 sphere(p,.24,skin,Vector3(0,1.57,0))
 cyl(p,.11,.65,skin,Vector3(-.35,.92,0),14).rotation_degrees.z=10
 cyl(p,.11,.65,skin,Vector3(.35,.92,0),14).rotation_degrees.z=-10
 cyl(p,.13,.78,mat(pants,.82),Vector3(-.15,.28,0),14)
 cyl(p,.13,.78,mat(pants,.82),Vector3(.15,.28,0),14)
 return p

func build_street_life() -> void:
 for side in [-1,1]:
  for i in range(3):
   var x: float = -8 + i*8 + side*rng.randf_range(-.5,.5)
   var z: float = 2.7 + side*.75
   cyl(self,.48,.08,mat(c("#205d91"),.5,.2),Vector3(x,.52,z),28)
   cyl(self,.06,.5,mat(c("#475569"),.4,.5),Vector3(x,.26,z),12)
   for dx in [-0.75,0.75]: box(self,Vector3(.42,.55,.42),mat(c("#a82038"),.75),Vector3(x+dx,.28,z+rng.randf_range(-.4,.4)))
 for i in range(5): spawn_car(i)
 for i in range(7):
  var ped := make_person([Color8(190,70,95),Color8(40,145,120),Color8(65,100,210),Color8(210,145,55)][i%4],Color8(30,45,80))
  ped.position=Vector3(rng.randf_range(-15,15),0,rng.randf_range(-6.5,5.8)); ped.scale=Vector3.ONE*.82; ped.set_meta("speed",rng.randf_range(.35,.8)*(1 if i%2==0 else -1)); add_child(ped); walkers.append(ped)

func spawn_car(i:int) -> void:
 var car := Node3D.new(); var dir := 1 if i%2==0 else -1
 var bodyc:Color=[c("#2359d1"),c("#d6b13f"),c("#a51e36"),c("#e8e8e8"),c("#25a18e")][i%5]
 box(car,Vector3(2.0,.48,.95),mat(bodyc,.35,.2),Vector3(0,.45,0))
 box(car,Vector3(1.1,.38,.78),mat(c("#111827"),.18,.35),Vector3(-.05,.82,0))
 box(car,Vector3(.08,.13,.18),mat(c("#fff4b8"),.2,0,c("#fff4b8"),1.8),Vector3(dir*.99,.46,-.3))
 box(car,Vector3(.08,.13,.18),mat(c("#ff2b3e"),.2,0,c("#ff2b3e"),1.5),Vector3(-dir*.99,.46,.3))
 box(car,Vector3(1.2,.035,.07),mat(c("#fff4b8"),.3,0,c("#fff4b8"),.8),Vector3(-dir*1.35,.42,-.3))
 box(car,Vector3(1.2,.035,.07),mat(c("#ff2b3e"),.3,0,c("#ff2b3e"),.7),Vector3(dir*1.35,.42,.3))
 car.position=Vector3(rng.randf_range(-17,17),0,-4.25 if dir==1 else -2.9)
 car.rotation_degrees.y=0 if dir==1 else 180
 car.set_meta("dir",dir); add_child(car); cars.append(car)

func build_ui() -> void:
 var layer := CanvasLayer.new(); add_child(layer)
 var root := Control.new(); root.set_anchors_preset(Control.PRESET_FULL_RECT); var th := Theme.new(); th.default_font=cairo_font; root.theme=th; layer.add_child(root)
 var top := HBoxContainer.new(); top.position=Vector2(18,12); top.add_theme_constant_override("separation",16); root.add_child(top)
 for key in ["score","day","served","combo","lives","time"]:
  var lab := Label.new(); lab.add_theme_font_size_override("font_size",22); top.add_child(lab); ui[key]=lab
 var orders := VBoxContainer.new(); orders.position=Vector2(18,75); orders.add_theme_constant_override("separation",8); root.add_child(orders); ui.orders=orders
 var bottom := HBoxContainer.new(); bottom.position=Vector2(250,628); bottom.add_theme_constant_override("separation",8); root.add_child(bottom); ui.bottom=bottom
 for i in range(8):
  var ing:Dictionary=INGREDIENTS[i]
  var b := Button.new(); b.text="%d  %s\n%s"%[i+1,ing.ar,ing.en]; b.custom_minimum_size=Vector2(106,62); b.pressed.connect(add_ingredient.bind(i)); bottom.add_child(b)
 var serve := Button.new(); serve.text="SERVE\nقدم"; serve.custom_minimum_size=Vector2(128,62); serve.pressed.connect(serve_bowl); bottom.add_child(serve); ui.serve=serve
 var clear := Button.new(); clear.text="CLEAR\nامسح"; clear.custom_minimum_size=Vector2(110,62); clear.pressed.connect(clear_bowl); bottom.add_child(clear)
 var bowl_label := Label.new(); bowl_label.position=Vector2(18,625); bowl_label.add_theme_font_size_override("font_size",18); root.add_child(bowl_label); ui.bowl=bowl_label
 var toast := Label.new(); toast.position=Vector2(430,525); toast.add_theme_font_size_override("font_size",24); root.add_child(toast); ui.toast=toast
 var panel := PanelContainer.new(); panel.position=Vector2(390,190); panel.custom_minimum_size=Vector2(500,250); root.add_child(panel); ui.panel=panel
 var vb := VBoxContainer.new(); vb.add_theme_constant_override("separation",18); panel.add_child(vb)
 var title := Label.new(); title.text="كشري رش 3D — Godot"; title.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER; title.add_theme_font_size_override("font_size",38); vb.add_child(title)
 var desc := Label.new(); desc.text="ركّب طلب كل زبون بنفس الترتيب قبل ما صبره يخلص.\nClick ingredients or press 1–8, Space to serve, Q/W/E select."; desc.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER; desc.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART; vb.add_child(desc)
 var start := Button.new(); start.text="Start the Rush"; start.custom_minimum_size=Vector2(230,58); start.pressed.connect(start_game); vb.add_child(start); ui.start=start
 update_hud()

func play_sound(stream:AudioStream, volume:=-8.0) -> void:
 var p := AudioStreamPlayer.new(); p.stream=stream; p.volume_db=volume; add_child(p); p.play(); p.finished.connect(p.queue_free)

func start_game() -> void:
 started=true; running=true; score=0; lives=3; served=0; quota=5+day; elapsed=0; combo=0; bowl.clear(); clear_customers(); ui.panel.hide(); toast("الليلة بدأت — جهز الكشري")
 play_sound(snd_bell,-6)
 var amb := AudioStreamPlayer.new(); amb.name="StreetAmbience"; amb.stream=snd_street; amb.volume_db=-23; add_child(amb); amb.finished.connect(amb.play); amb.play()
 for i in range(3): spawn_customer()
 update_hud()

func clear_customers() -> void:
 for cu in customers: if is_instance_valid(cu.node): cu.node.queue_free()
 customers.clear()

func spawn_customer() -> void:
 if customers.size()>=5: return
 var idx := rng.randi_range(0,NAMES.size()-1)
 var count := clampi(3+day/2,3,6)
 var order:Array=[]
 for i in range(count): order.append(rng.randi_range(0,7))
 var critic: bool = rng.randf()<min(.18,.06+day*.015)
 var shirt := Color8(242,201,76) if critic else Color8(rng.randi_range(50,220),rng.randi_range(50,170),rng.randi_range(70,220))
 var node := make_person(shirt,Color8(35,45,80)); node.position=Vector3(8.5,0,3.8); add_child(node)
 var patience := (24.0-day*1.1)*(.78 if critic else 1.0)
 var cu := {"node":node,"order":order,"name":"Food Critic" if critic else NAMES[idx],"ar":"الناقد" if critic else AR_NAMES[idx],"critic":critic,"patience":patience,"max_patience":patience,"slot":customers.size()}
 customers.append(cu)

func add_ingredient(i:int) -> void:
 if not running: return
 if bowl.size()<9:
  bowl.append(i); update_bowl(); update_bowl_ui()
  spawn_puff(Vector3(-2.8+(i%4)*1.85,2.2,-.55+floor(i/4)*.9),INGREDIENTS[i].color)
  play_sound(snd_scoop,-14)

func clear_bowl() -> void:
 if not running: return
 bowl.clear(); update_bowl(); update_bowl_ui()

func serve_bowl() -> void:
 if not running or customers.is_empty() or bowl.is_empty(): return
 selected=clampi(selected,0,customers.size()-1)
 var cu:Dictionary=customers[selected]
 var want:Array=cu.order
 if bowl==want:
  served+=1; combo+=1
  var pts := (60+int((cu.patience/cu.max_patience)*35)+combo*8)*(2 if cu.get("critic",false) else 1)
  score += pts
  toast(("الناقد انبهر! +%d"%pts) if cu.get("critic",false) else ("برافو! +%d — كومبو x%d"%[pts,combo]))
  remove_customer(selected,true)
  play_sound(snd_success,-9)
  if served>=quota: end_day()
 else:
  combo=0; score=max(0,score-15); toast("الطلب غلط! راجع الترتيب"); play_sound(snd_error,-8)
 bowl.clear(); update_bowl(); update_bowl_ui(); update_hud(); render_orders()

func remove_customer(index:int,happy:bool) -> void:
 if index<0 or index>=customers.size(): return
 var cu:Dictionary=customers[index]
 if is_instance_valid(cu.node): cu.node.queue_free()
 customers.remove_at(index)
 if happy: spawn_customer()
 selected=clampi(selected,0,max(0,customers.size()-1))

func end_day() -> void:
 running=false; day+=1; quota=5+day
 toast("اليوم خلص! استعداد لليوم %d"%day)
 await get_tree().create_timer(2.0).timeout
 if lives>0:
  running=true; elapsed=0; served=0; combo=0; spawn_customer(); update_hud()

func game_over() -> void:
 running=false; ui.panel.show(); ui.start.text="Play Again"; day=1
 toast("Game Over")

func update_bowl() -> void:
 for v in bowl_visuals: if is_instance_valid(v): v.queue_free()
 bowl_visuals.clear()
 for i in range(bowl.size()):
  var ing:Dictionary=INGREDIENTS[bowl[i]]
  var layer := cyl(self,.52,.07,mat(ing.color,.45,0,ing.color,.16),Vector3(0,1.91+i*.075,0),36)
  layer.scale.z=.76; bowl_visuals.append(layer)

func update_bowl_ui() -> void:
 var parts:Array=[]
 for idx in bowl: parts.append(INGREDIENTS[idx].ar)
 ui.bowl.text="YOUR BOWL / الطبق: "+(" — ".join(parts) if parts.size() else "empty")

func render_orders() -> void:
 var hash := str(customers.size())+str(selected)
 for cu in customers: hash += str(cu.order)+str(int(cu.patience*2))
 if hash==last_order_hash: return
 last_order_hash=hash
 for ch in ui.orders.get_children(): ch.queue_free()
 for i in range(customers.size()):
  var cu:Dictionary=customers[i]
  var lab := Label.new(); lab.add_theme_font_size_override("font_size",18)
  var names:Array=[]
  for ing in cu.order: names.append(INGREDIENTS[ing].ar)
  lab.text=("> " if i==selected else "")+cu.name+" / "+cu.ar+": "+" — ".join(names)+"  %.0fs"%cu.patience
  ui.orders.add_child(lab)

func toast(text:String) -> void:
 ui.toast.text=text
 var tw := create_tween(); ui.toast.modulate.a=1; tw.tween_property(ui.toast,"modulate:a",0.0,2.0).set_delay(1.2)

func update_hud() -> void:
 ui.score.text="SCORE %d"%score; ui.day.text="DAY %d"%day; ui.served.text="SERVED %d/%d"%[served,quota]; ui.combo.text="STREAK %d"%combo
 ui.lives.text="LIVES %d"%max(0,lives); ui.time.text="TIME %d"%int(max(0,DAY_LENGTH-elapsed))
 update_bowl_ui()

func spawn_puff(pos:Vector3,color:Color) -> void:
 var m := mat(Color(color.r,color.g,color.b,.34),.8); m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
 var p := sphere(self,rng.randf_range(.06,.13),m,pos)
 p.set_meta("life",.8); steam.append(p)

func _process(delta:float) -> void:
 var t := Time.get_ticks_msec()/1000.0
 if running:
  elapsed += delta; spawn_timer-=delta
  if not rush_warned and elapsed>DAY_LENGTH*.42:
   rush_warned=true; rush_until=elapsed+14.0; spawn_customer(); spawn_customer(); toast("ساعة الذروة! زبائن كتير جايين"); play_sound(snd_bell,-10)
  if spawn_timer<=0:
   spawn_customer(); spawn_timer=(max(1.4,2.8-day*.15) if rush_until>elapsed else max(2.8,6.0-day*.35))+rng.randf_range(0,1.2)
  for i in range(customers.size()-1,-1,-1):
   var cu:Dictionary=customers[i]
   cu.patience-=delta
   if cu.patience<=0:
    lives-=1; combo=0; toast("زبون زعلان مشي!"); play_sound(snd_error,-10); remove_customer(i,false)
    if lives<=0: game_over()
  if running and elapsed>=DAY_LENGTH:
   if served>=quota: end_day()
   else: lives-=1; elapsed=0; toast("الكوتا ما خلصتش!"); update_hud()
   if lives<=0: game_over()
  update_hud(); render_orders()
 for car in cars:
  var dir:int=car.get_meta("dir"); car.position.x += dir*delta*(3.4+day*.15)
  if car.position.x>18: car.position.x=-18
  if car.position.x<-18: car.position.x=18
 for ped in walkers:
  ped.position.x += float(ped.get_meta("speed"))*delta
  ped.rotation_degrees.y=90 if float(ped.get_meta("speed"))>0 else -90
  ped.position.y=abs(sin(t*5.5+ped.position.z))*.025
  if ped.position.x>17: ped.position.x=-17
  if ped.position.x<-17: ped.position.x=17
 for i in range(customers.size()):
  var cu:Dictionary=customers[i]; var target_x := -3.6+i*1.8
  cu.node.position.x += (target_x-cu.node.position.x)*delta*2.4
  cu.node.position.z += (3.6-cu.node.position.z)*delta*2.4
  cu.node.rotation_degrees.y=180+sin(t*2+i)*4
  cu.node.position.y=abs(sin(t*4.5+i))*.035
 if customers.size():
  selected=clampi(selected,0,customers.size()-1)
  selection_ring.visible=true; selection_ring.position.x=customers[selected].node.position.x; selection_ring.position.z=customers[selected].node.position.z; selection_ring.scale=Vector3.ONE*(1+sin(t*5)*.08)
 else: selection_ring.visible=false
 steam_timer-=delta
 if steam_timer<=0:
  steam_timer=.16
  var pot := rng.randi_range(0,7)
  spawn_puff(Vector3(-2.8+(pot%4)*1.85+rng.randf_range(-.08,.08),2.2,-.55+floor(pot/4)*.9),Color(.75,.82,1.0,.28))
 for i in range(steam.size()-1,-1,-1):
  var p=steam[i]; var life:float=p.get_meta("life")-delta; p.set_meta("life",life); p.position.y+=delta*.9; p.scale*=1+delta*.9
  if life<=0: steam.remove_at(i); p.queue_free()
 var radius := 12.8*cam_zoom
 camera.position=Vector3(sin(cam_yaw)*radius+sin(t*.18)*.2,5.4+cam_pitch,cos(cam_yaw)*radius)
 camera.look_at(Vector3(0,1.35,0),Vector3.UP)

func _unhandled_input(event:InputEvent) -> void:
 if event is InputEventKey and event.pressed and not event.echo:
  if event.keycode>=KEY_1 and event.keycode<=KEY_8: add_ingredient(event.keycode-KEY_1)
  elif event.keycode==KEY_SPACE: serve_bowl()
  elif event.keycode==KEY_BACKSPACE or event.keycode==KEY_DELETE: clear_bowl()
  elif event.keycode==KEY_Q: selected=max(0,selected-1)
  elif event.keycode==KEY_E: selected=min(max(0,customers.size()-1),selected+1)
  elif event.keycode==KEY_W: selected=(selected+1)%max(1,customers.size())
  elif event.keycode==KEY_LEFT: cam_yaw=clamp(cam_yaw+.10,-1.0,1.0)
  elif event.keycode==KEY_RIGHT: cam_yaw=clamp(cam_yaw-.10,-1.0,1.0)
  elif event.keycode==KEY_UP: cam_pitch=clamp(cam_pitch+.25,-1.0,2.0)
  elif event.keycode==KEY_DOWN: cam_pitch=clamp(cam_pitch-.25,-1.0,2.0)
  elif event.keycode==KEY_EQUAL: cam_zoom=clamp(cam_zoom-.06,.75,1.35)
  elif event.keycode==KEY_MINUS: cam_zoom=clamp(cam_zoom+.06,.75,1.35)
 if event is InputEventMouseMotion and (event.button_mask&MOUSE_BUTTON_MASK_LEFT):
  cam_yaw=clamp(cam_yaw-event.relative.x*.004,-1.0,1.0)
  cam_pitch=clamp(cam_pitch+event.relative.y*.012,-1.0,2.0)
