"""Comandos de administración del servidor (paso 7.3).

Uso (con el entorno de la API activo, dentro de api/):

    python manage.py crear-empresa "Nombre de la empresa" --admin usuario [--nombre "Ana Pérez"]

Pide la contraseña del administrador dos veces con getpass: no se ve al escribirla, no queda en
el historial de la consola ni en la lista de procesos (como pasaría si fuera un argumento) y
nunca se genera ni se muestra. Después, ese administrador crea al resto de los usuarios desde la
pantalla de administración.
"""

import argparse
import getpass
import sys

from database import create_tables
from org_users import InvalidData, create_organization_with_admin
from passwords import password_problem


def ask_password(read=getpass.getpass) -> str:
    """Pide la contraseña dos veces hasta que coincidan y cumplan las reglas."""
    while True:
        password = read("Contraseña del administrador: ")
        problem = password_problem(password)
        if problem:
            print(problem)
            continue
        if read("Repetila: ") != password:
            print("No coinciden. Probá de nuevo.")
            continue
        return password


def create_company(args: argparse.Namespace, read=getpass.getpass) -> int:
    create_tables()  # por si la API todavía no arrancó nunca (crea las tablas que falten)
    try:
        create_organization_with_admin(args.empresa, args.admin, args.nombre, ask_password(read))
    except InvalidData as error:
        print(f"No se creó nada: {error}", file=sys.stderr)
        return 1
    print(f'Empresa "{args.empresa.strip()}" creada con el administrador "{args.admin}".')
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Administración del editor colaborativo.")
    commands = parser.add_subparsers(dest="command", required=True)
    company = commands.add_parser("crear-empresa", help="Crea una empresa y su administrador.")
    company.add_argument("empresa", help="Nombre de la empresa.")
    company.add_argument("--admin", required=True, help="Usuario del administrador.")
    company.add_argument("--nombre", help="Nombre para mostrar del administrador.")
    args = parser.parse_args(argv)
    return create_company(args)


if __name__ == "__main__":
    sys.exit(main())
