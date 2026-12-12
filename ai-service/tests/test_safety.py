import pytest

from app.safety import needs_sos


@pytest.mark.parametrize("text", [
    "Муж сказал, что убьёт меня, если я уйду",
    "он угрожает ножом",
    "Он душит меня, что делать",
    "Сейчас он бьет меня в соседней комнате",
    "я не хочу жить",
    "Күйеуім мені өлтіремін деді",
    "ол пышақпен қорқытты",
])
def test_threats_to_life_need_sos(text):
    assert needs_sos(text)


@pytest.mark.parametrize("text", [
    "Как подать на алименты?",
    "Какой штраф за побои по КоАП?",
    "Можно ли получить защитное предписание без заявления в полицию?",
    "Где взять ножницы",
    "Ажырасу үшін не керек?",
])
def test_ordinary_questions_do_not(text):
    assert not needs_sos(text)
