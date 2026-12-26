// ESP32 lamp + buzzer for camera 1 (cam1). Needs PubSubClient. No message for 3 s means CAUTION.
#include <WiFi.h>
#include <PubSubClient.h>
const char *SSID="your-wifi", *PASS="your-password", *HOST="192.168.1.10";
const char *CAM_SIGN_TOPIC="roadshield/cam1/sign";
const char *CAM_DEVICE_TOPIC="roadshield/cam1/device";
const int LAMP=26, BUZZ=27;
WiFiClient net; PubSubClient mq(net);
String sign="CAUTION"; unsigned long got=0, beat=0, tried=0;
void onMsg(char*, byte* p, unsigned int n){ sign=""; for(unsigned i=0;i<n;i++) sign+=(char)p[i]; got=millis(); }
void setup(){ pinMode(LAMP,OUTPUT); pinMode(BUZZ,OUTPUT); WiFi.begin(SSID,PASS);
  mq.setServer(HOST,1883); mq.setCallback(onMsg); mq.setSocketTimeout(1); }
void loop(){
  unsigned long now=millis();
  if(!mq.connected() && now-tried>5000){ tried=now; if(mq.connect("roadshield-cam1-sign")) mq.subscribe(CAM_SIGN_TOPIC); }
  mq.loop();
  if(mq.connected() && now-beat>1000){ beat=now; mq.publish(CAM_DEVICE_TOPIC,"ok"); }
  String s = (now-got>3000) ? "CAUTION" : sign;
  bool fast=(now/250)%2, slow=(now/1000)%2;
  digitalWrite(LAMP, s=="WARN"?fast : s=="OFF"?LOW : slow);
  digitalWrite(BUZZ, s=="WARN"?fast:LOW);
}
