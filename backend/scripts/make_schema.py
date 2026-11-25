"""Azure SQL용 CREATE TABLE 스크립트(sql/schema.sql)를 models.py에서 생성한다.
python -m scripts.make_schema
"""
from pathlib import Path

from sqlalchemy.dialects import mssql
from sqlalchemy.schema import CreateIndex, CreateTable

from app import models  # noqa: F401
from app.db import Base


def main() -> None:
    dialect = mssql.dialect()
    dialect.server_version_info = (16,)  # JSON/NVARCHAR(max)를 최신 문법으로
    dialect.deprecate_large_types = True
    statements = []
    for table in Base.metadata.sorted_tables:
        statements.append(str(CreateTable(table).compile(dialect=dialect)).strip())
        statements += [str(CreateIndex(i).compile(dialect=dialect)) for i in table.indexes]
    out = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"
    out.write_text("-- scripts/make_schema.py 로 생성됨\n\n"
                   + ";\n\n".join(statements) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
