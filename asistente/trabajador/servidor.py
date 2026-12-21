# Trabajador local del asistente. Escucha solo en este equipo.
# Una inferencia a la vez. No registra fotos, cuerpos ni secretos.
import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import torch

HOST = "127.0.0.1"
PUERTO = int(os.environ["ASISTENTE_PUERTO"])
SECRETO = os.environ["ASISTENTE_SECRETO"].encode()
MAXIMO = 8_388_608
DEMORA_MS = int(os.environ.get("ASISTENTE_DEMORA_MS", "0") or "0")
motor = None
ocupado_prueba = False


class Servicio(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, formato, *args):
        return

    def responder(self, codigo, cuerpo, mime="application/json; charset=utf-8"):
        datos = cuerpo if isinstance(cuerpo, bytes) else json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def origen_local(self):
        return self.headers.get("Host", "").split(":")[0] == HOST

    def do_GET(self):
        if not self.origen_local() or self.path != "/estado":
            self.responder(404, {"listo": False})
            return
        ocupado = bool(ocupado_prueba or (motor and motor.lock.locked()))
        self.responder(200, {"listo": motor is not None, "version": getattr(motor, "version", None), "ocupado": ocupado})

    def do_POST(self):
        if not self.origen_local():
            self.responder(403, {"estado": "no_disponible", "sugerencias": []})
            return
        if self.headers.get("X-Asistente-Secreto", "").encode() != SECRETO:
            self.responder(401, {"estado": "no_disponible", "sugerencias": []})
            return
        if self.path != "/sugerir":
            self.responder(404, {"estado": "no_disponible", "sugerencias": []})
            return
        largo = int(self.headers.get("Content-Length", "0") or "0")
        if largo < 1 or largo > MAXIMO:
            self.responder(200, {"version": motor.version, "estado": "foto_invalida", "sugerencias": []})
            return
        foto = self.rfile.read(largo)
        global ocupado_prueba
        if DEMORA_MS > 0:
            if ocupado_prueba or motor.lock.locked():
                self.responder(200, {"version": motor.version, "estado": "ocupado", "sugerencias": []})
                return
            ocupado_prueba = True
            try:
                time.sleep(DEMORA_MS / 1000)
            finally:
                ocupado_prueba = False
        resultado = motor.sugerir(foto, 1500)
        if self.headers.get("X-Asistente-Medicion") != "1":
            resultado.pop("metricas", None)
        self.responder(200, resultado)


if __name__ == "__main__":
    torch.set_num_threads(4)
    from motor import Asistente

    motor = Asistente()
    print("asistente-listo", flush=True)
    ThreadingHTTPServer((HOST, PUERTO), Servicio).serve_forever()
